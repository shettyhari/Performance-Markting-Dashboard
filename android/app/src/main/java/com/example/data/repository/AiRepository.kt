package com.example.data.repository

import android.util.Log
import com.example.data.model.ChatMessageEntity
import com.example.data.remote.LiveDashboard
import com.example.domain.AnalyticsSnapshot
import com.example.domain.QlarityFormat
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeout

private const val TAG = "FirebaseAiRepo"
private const val PRIMARY_MODEL = "gemini-4-hydrogen"
private const val FALLBACK_MODEL = "gemini-3.5-flash-lite"
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L

private val TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:429|503|504)\\b")
private val NON_TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:400|401|403)\\b")
private val TRANSIENT_SERVER_ERROR_PHRASES = listOf(
    "unavailable",
    "overloaded",
    "high demand",
    "resource exhausted",
    "resource_exhausted",
    "quota",
    "rate limit",
    "too many requests",
    "deadline exceeded"
)

data class AiReply(
    val text: String,
    val lookedUp: String,
    val isSample: Boolean = false
)

interface AiRepository {
    val isLiveAiEnabled: Boolean
    suspend fun ask(
        question: String,
        snapshot: AnalyticsSnapshot,
        liveDashboard: LiveDashboard? = null,
        history: List<ChatMessageEntity> = emptyList(),
        onChunk: (String) -> Unit = {}
    ): AiReply

    suspend fun generateMorningDigest(
        snapshot: AnalyticsSnapshot,
        liveDashboard: LiveDashboard? = null,
        onChunk: (String) -> Unit = {}
    ): AiReply
}

class FirebaseAiRepository : AiRepository {
    override val isLiveAiEnabled: Boolean = true

    private val systemPrompt = content {
        text(
            """
            You are Ask Qlarity, a concise senior performance marketing analyst embedded inside the Qlarity Android app.
            Rules:
            - Answer strictly using the Workspace Snapshot provided in the prompt. Never fabricate numbers, dates, campaigns, or trends.
            - If a metric is null or missing (e.g., Sales or Estimated Revenue unconfigured), state "N/A".
            - Use the workspace's currency symbol exactly as shown.
            - Remember Qlarity's data definitions: repeat leads are excluded from CRM lead totals; Estimated Revenue = Won sales × configured brand deal value; "Outside listed brands" spend is separate from listed brands.
            - Keep answers scannable, crisp, and plain-text friendly with short bullet points (•) and concrete next actions. Avoid Markdown tables and code fences.
            """.trimIndent()
        )
    }

    private fun createModel(modelName: String, level: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            systemInstruction = systemPrompt,
            generationConfig = generationConfig {
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            }
        )

    private val primaryModel by lazy {
        // gemini-4-hydrogen rejects MINIMAL with HTTP 400; LOW keeps latency low safely.
        createModel(modelName = PRIMARY_MODEL, level = ThinkingLevel.LOW)
    }

    private val fallbackModel by lazy {
        createModel(modelName = FALLBACK_MODEL, level = ThinkingLevel.MINIMAL)
    }

    private fun isTransientAiFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) {
            return true
        }
        if (e is ServerException) {
            val message = e.message.orEmpty().lowercase()
            if ("app check" in message || NON_TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message)) {
                return false
            }
            return TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message) ||
                TRANSIENT_SERVER_ERROR_PHRASES.any { phrase -> phrase in message }
        }
        return false
    }

    private suspend fun <T> runWithFallback(
        block: suspend (GenerativeModel, String) -> T
    ): Pair<T, String> {
        try {
            val result = withTimeout(PRIMARY_TIMEOUT_MS) { block(primaryModel, PRIMARY_MODEL) }
            return result to PRIMARY_MODEL
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(TAG, "Primary model $PRIMARY_MODEL timed out after ${PRIMARY_TIMEOUT_MS}ms; failing over", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientAiFailure(e)) {
                throw e
            }
            Log.w(TAG, "Primary model $PRIMARY_MODEL hit transient failure; failing over", e)
        }
        val fallbackResult = withTimeout(FALLBACK_TIMEOUT_MS) { block(fallbackModel, FALLBACK_MODEL) }
        return fallbackResult to FALLBACK_MODEL
    }

    override suspend fun ask(
        question: String,
        snapshot: AnalyticsSnapshot,
        liveDashboard: LiveDashboard?,
        history: List<ChatMessageEntity>,
        onChunk: (String) -> Unit
    ): AiReply {
        val chatHistory = buildGeminiHistory(history)
        val contextBlock = if (liveDashboard != null) {
            buildLiveContext(liveDashboard)
        } else {
            buildWorkspaceContext(snapshot)
        }
        val sourceLabel = if (liveDashboard != null) {
            "${liveDashboard.workspaceName} (${liveDashboard.from} – ${liveDashboard.to})"
        } else {
            "${snapshot.workspace.name} · ${snapshot.activeMonth}"
        }
        val userPrompt = """
            Workspace Snapshot ($sourceLabel):
            $contextBlock

            User question:
            $question
        """.trimIndent()

        val (replyText, modelUsed) = runWithFallback { model, _ ->
            val chat = model.startChat(history = chatHistory)
            val accumulated = StringBuilder()
            chat.sendMessageStream(userPrompt).collect { chunk ->
                val delta = chunk.text
                if (!delta.isNullOrEmpty()) {
                    accumulated.append(delta)
                    onChunk(accumulated.toString())
                }
            }
            accumulated.toString().trim()
        }

        if (replyText.isBlank()) {
            throw IllegalStateException("Gemini returned an empty response. Please try again.")
        }

        return AiReply(
            text = replyText,
            lookedUp = "Gemini ($modelUsed) · $sourceLabel",
            isSample = false
        )
    }

    override suspend fun generateMorningDigest(
        snapshot: AnalyticsSnapshot,
        liveDashboard: LiveDashboard?,
        onChunk: (String) -> Unit
    ): AiReply {
        val contextBlock = if (liveDashboard != null) {
            buildLiveContext(liveDashboard)
        } else {
            buildWorkspaceContext(snapshot)
        }
        val wsLabel = liveDashboard?.workspaceName ?: snapshot.workspace.name
        val periodLabel = if (liveDashboard != null) {
            "${liveDashboard.from} – ${liveDashboard.to}"
        } else {
            snapshot.activeMonth
        }
        val prompt = """
            Write an executive Morning Performance Digest for $wsLabel ($periodLabel) based strictly on the snapshot below.
            Include:
            1. Headline KPI pulse (spend, CRM leads, qualified leads, junk, sales, est. revenue, CPL, CPQL, CTR).
            2. Winning brand/campaign and the biggest area needing attention (citing exact numbers).
            3. Status breakdown observations.
            4. Exactly 3 concrete, prioritized actions for today.

            Workspace Snapshot:
            $contextBlock
        """.trimIndent()

        val (replyText, modelUsed) = runWithFallback { model, _ ->
            val accumulated = StringBuilder()
            model.generateContentStream(prompt).collect { chunk ->
                val delta = chunk.text
                if (!delta.isNullOrEmpty()) {
                    accumulated.append(delta)
                    onChunk(accumulated.toString())
                }
            }
            accumulated.toString().trim()
        }

        if (replyText.isBlank()) {
            throw IllegalStateException("Gemini returned an empty digest. Please try again.")
        }

        return AiReply(
            text = replyText,
            lookedUp = "Morning Digest · Gemini ($modelUsed) · $periodLabel",
            isSample = false
        )
    }

    private fun buildGeminiHistory(messages: List<ChatMessageEntity>): List<Content> {
        val trimmed = messages
            .filter { it.text.isNotBlank() && !it.isSample }
            .takeLast(8)
        val firstUserIdx = trimmed.indexOfFirst { it.isUser }
        if (firstUserIdx == -1) return emptyList()
        return trimmed.drop(firstUserIdx).map { msg ->
            content(role = if (msg.isUser) "user" else "model") {
                text(msg.text)
            }
        }
    }

    private fun buildLiveContext(d: LiveDashboard): String {
        val sym = when (d.currency.uppercase()) {
            "INR" -> "₹"; "USD" -> "$"; "EUR" -> "€"; "GBP" -> "£"; "AED" -> "AED "; "SGD" -> "S$"; "AUD" -> "A$"
            else -> "${d.currency} "
        }
        val t = d.total
        return buildString {
            appendLine("LIVE Workspace: ${d.workspaceName} | CRM: ${d.crmName} | Currency: ${d.currency} ($sym) | Period: ${d.from} to ${d.to} | Filter brand: ${d.brand.ifBlank { "All listed brands" }}")
            appendLine("Sales configured: ${d.salesConfigured} | Read-only: ${d.readOnly}")
            appendLine(
                "Totals: Spend=${QlarityFormat.currencyExact(t.spend, sym)}, " +
                    "MetaLeads=${QlarityFormat.int(t.metaLeads)}, " +
                    "CRMLeads=${QlarityFormat.int(t.crm)} (repeats excluded), " +
                    "Qualified=${QlarityFormat.int(t.ql)}, QLRate=${t.qlRate?.let { QlarityFormat.pct(it * 100.0) } ?: "N/A"}, " +
                    "Junk=${QlarityFormat.int(t.junk)}, JunkRate=${t.junkRate?.let { QlarityFormat.pct(it * 100.0) } ?: "N/A"}, " +
                    "Sales=${t.won?.let { QlarityFormat.int(it) } ?: "N/A"}, " +
                    "EstRevenue=${QlarityFormat.currencyExact(t.estRevenue, sym)}, " +
                    "CPL=${QlarityFormat.currencyExact(t.cpl, sym)}, " +
                    "CPQL=${QlarityFormat.currencyExact(t.cpql, sym)}, " +
                    "CostPerSale=${QlarityFormat.currencyExact(t.costPerSale, sym)}, " +
                    "CTR=${t.ctr?.let { QlarityFormat.pct(it * 100.0, 2) } ?: "N/A"}, " +
                    "Clicks=${t.clicks}, Impressions=${t.impressions}"
            )
            if (d.brands.isNotEmpty()) {
                appendLine("Brands:")
                d.brands.sortedByDescending { it.spend }.take(15).forEach { b ->
                    appendLine("  - ${b.brand}: Spend=${QlarityFormat.currencyExact(b.spend, sym)}, MetaLeads=${QlarityFormat.int(b.metaLeads)}, CRM=${b.crm}, QL=${b.ql}, Junk=${b.junk}, Sales=${b.won ?: "N/A"}, EstRev=${QlarityFormat.currencyExact(b.estRevenue, sym)}, CPL=${QlarityFormat.currencyExact(b.cpl, sym)}, CPQL=${QlarityFormat.currencyExact(b.cpql, sym)}")
                }
            }
            if (d.outsideListedBrands.isNotEmpty()) {
                appendLine("Outside listed brands (not in totals): " + d.outsideListedBrands.joinToString("; ") { "${it.brand}: spend=${QlarityFormat.currencyExact(it.spend, sym)}, crm=${it.crm}" })
            }
            if (d.campaigns.isNotEmpty()) {
                appendLine("Top Campaigns:")
                d.campaigns.take(15).forEach { c ->
                    appendLine("  - ${c.campaign} (${c.brand}): Spend=${QlarityFormat.currencyExact(c.spend, sym)}, MetaLeads=${QlarityFormat.int(c.metaLeads)}, CRM=${c.crm}, QL=${c.ql}, Junk=${c.junk}, CPL=${QlarityFormat.currencyExact(c.cpl, sym)}, CPQL=${QlarityFormat.currencyExact(c.cpql, sym)}, CTR=${c.ctr?.let { QlarityFormat.pct(it * 100.0, 2) } ?: "N/A"}")
                }
            }
            if (d.statuses.isNotEmpty()) {
                appendLine("CRM Statuses: " + d.statuses.take(15).joinToString(", ") { "${it.status}=${it.count} (${it.kind})" })
            }
            if (d.definitions.isNotBlank()) {
                appendLine("Definitions: ${d.definitions}")
            }
        }.trim()
    }

    private fun buildWorkspaceContext(snapshot: AnalyticsSnapshot): String {
        val ws = snapshot.workspace
        val sym = ws.currencySymbol
        val k = snapshot.kpis
        return buildString {
            appendLine("Workspace: ${ws.name} | CRM: ${ws.crmName} | Currency: ${ws.currencyCode} ($sym) | SLA: ${ws.slaMinutes} min | Working hours: ${ws.workStartHour}:00–${ws.workEndHour}:00")
            appendLine("Sales configured: ${snapshot.salesConfigured} | Deal values configured: ${snapshot.dealValuesConfigured}")
            appendLine(
                "Totals: Spend=${QlarityFormat.currencyCompact(k.spend, sym)} (${QlarityFormat.currencyExact(k.spend, sym)}), " +
                    "AdPlatformLeads=${QlarityFormat.int(k.metaLeads)}, CRMLeads=${QlarityFormat.int(k.crmLeads)} (repeatExcluded=${k.repeatLeadsExcluded}), " +
                    "QualifiedLeads=${QlarityFormat.int(k.qualifiedLeads)}, QLRate=${QlarityFormat.pct(k.qlRatePct)}, " +
                    "Sales=${k.sales?.let { QlarityFormat.int(it) } ?: "N/A"}, " +
                    "EstRevenue=${QlarityFormat.currencyCompact(k.estRevenue, sym)}, " +
                    "CPL=${QlarityFormat.currencyExact(k.cpl, sym)}, " +
                    "CPQL=${QlarityFormat.currencyExact(k.cpql, sym)}, " +
                    "CostPerSale=${QlarityFormat.currencyExact(k.costPerSale, sym)}, " +
                    "EstROAS=${QlarityFormat.roas(k.roas)}, " +
                    "ROI=${QlarityFormat.pct(k.roiPct)}, " +
                    "LeadToSale=${QlarityFormat.pct(k.conversionRatePct)}, " +
                    "CTR=${QlarityFormat.pct(k.ctrPct)}, CPC=${QlarityFormat.currencyExact(k.cpc, sym)}, " +
                    "PlatformPurchases=${QlarityFormat.int(k.purchases)}"
            )
            appendLine("Channels:")
            snapshot.channels.forEach { c ->
                appendLine("  - ${c.channel}: Spend=${QlarityFormat.currencyCompact(c.spend, sym)}, Leads=${QlarityFormat.int(c.leads)}, QL=${c.ql}, CPL=${QlarityFormat.currencyExact(c.cpl, sym)}, CPQL=${QlarityFormat.currencyExact(c.cpql, sym)}")
            }
            appendLine("Brands (outside listed brands spend=${QlarityFormat.currencyCompact(snapshot.outsideBrandsSpend, sym)}):")
            snapshot.brands.forEach { b ->
                appendLine("  - ${b.brand}: Spend=${QlarityFormat.currencyCompact(b.spend, sym)}, Leads=${QlarityFormat.int(b.leads)}, CRM=${b.crmLeads}, QL=${b.ql}, Sales=${b.sales ?: "N/A"}, EstRev=${QlarityFormat.currencyCompact(b.estRevenue, sym)}, CPL=${QlarityFormat.currencyExact(b.cpl, sym)}, CPQL=${QlarityFormat.currencyExact(b.cpql, sym)}, ROAS=${QlarityFormat.roas(b.roas)}")
            }
            appendLine("Campaigns:")
            snapshot.campaigns.take(12).forEach { c ->
                appendLine("  - ${c.campaign} (${c.channel}, ${c.brand}, excluded=${c.isExcluded}): Spend=${QlarityFormat.currencyCompact(c.spend, sym)}, Leads=${QlarityFormat.int(c.leads)}, QL=${c.ql}, Sales=${c.sales ?: "N/A"}, CPL=${QlarityFormat.currencyExact(c.cpl, sym)}, CPQL=${QlarityFormat.currencyExact(c.cpql, sym)}, CTR=${QlarityFormat.pct(c.ctrPct)}, CPC=${QlarityFormat.currencyExact(c.cpc, sym)}")
            }
            appendLine("Status distribution: " + snapshot.statusDistribution.joinToString(", ") { "${it.label}=${it.count}" })
            appendLine("Median first-call TAT: ${snapshot.medianFirstCallMin?.let { "${"%.1f".format(it)} min" } ?: "N/A"} (SLA ${ws.slaMinutes} min)")
        }.trim()
    }
}
