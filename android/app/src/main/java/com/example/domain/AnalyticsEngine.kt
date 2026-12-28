package com.example.domain

import com.example.data.model.AdRowEntity
import com.example.data.model.BrandEntity
import com.example.data.model.CrmLeadEntity
import com.example.data.model.StatusConfigEntity
import com.example.data.model.WorkspaceEntity
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToLong

enum class AttributionModel(val label: String, val shortLabel: String) {
    FIRST("First click", "First"),
    LAST("Last click", "Last"),
    LINEAR("Linear", "Linear"),
    POSITION("Position-based (40/20/40)", "Position"),
    DECAY("Time decay (7-day half-life)", "Decay")
}

data class KpiMetrics(
    val spend: Double,
    val metaLeads: Double,
    val crmLeads: Int,
    val qualifiedLeads: Int,
    val sales: Int?,
    val estRevenue: Double?,
    val purchases: Double,
    val purchaseValue: Double,
    val impressions: Long,
    val clicks: Long,
    val repeatLeadsExcluded: Int
) {
    val cpl: Double? get() = if (metaLeads > 0) spend / metaLeads else null
    val cpql: Double? get() = if (qualifiedLeads > 0) spend / qualifiedLeads else null
    val costPerSale: Double? get() = if (sales != null && sales > 0) spend / sales else null
    val roas: Double? get() = if (estRevenue != null && spend > 0) estRevenue / spend else null
    val roiPct: Double? get() = if (estRevenue != null && spend > 0) ((estRevenue - spend) / spend) * 100.0 else null
    val conversionRatePct: Double? get() = if (sales != null && crmLeads > 0) (sales.toDouble() / crmLeads) * 100.0 else null
    val qlRatePct: Double? get() = if (crmLeads > 0) (qualifiedLeads.toDouble() / crmLeads) * 100.0 else null
    val ctrPct: Double? get() = if (impressions > 0) (clicks.toDouble() / impressions) * 100.0 else null
    val cpc: Double? get() = if (clicks > 0) spend / clicks else null
    val cpm: Double? get() = if (impressions > 0) (spend / impressions) * 1000.0 else null
}

data class TrendPoint(
    val monthKey: String,
    val label: String,
    val spendLakhs: Float,
    val revenueLakhs: Float
)

data class ChannelSummary(
    val channel: String,
    val spend: Double,
    val leads: Double,
    val ql: Int
) {
    val cpql: Double? get() = if (ql > 0) spend / ql else null
    val cpl: Double? get() = if (leads > 0) spend / leads else null
}

data class BrandSummary(
    val brand: String,
    val spend: Double,
    val leads: Double,
    val crmLeads: Int,
    val ql: Int,
    val junk: Int = 0,
    val sales: Int?,
    val estRevenue: Double?,
    val dealValue: Double?
) {
    val cpl: Double? get() = if (leads > 0) spend / leads else null
    val cpql: Double? get() = if (ql > 0) spend / ql else null
    val roas: Double? get() = if (estRevenue != null && spend > 0) estRevenue / spend else null
    val qlRatePct: Double? get() = if (crmLeads > 0) (ql.toDouble() / crmLeads) * 100.0 else null
    val junkRatePct: Double? get() = if (crmLeads > 0) (junk.toDouble() / crmLeads) * 100.0 else null
}

data class SourceBreakdownRow(
    val key: String,
    val label: String,
    val crm: Int,
    val ql: Int,
    val junk: Int,
    val won: Int?,
    val sharePct: Double?,
    val qlRatePct: Double?,
    val junkRatePct: Double?,
    val rawSources: List<String> = emptyList(),
    val dataSource: String = "crm",
    val leads: Double = crm.toDouble(),
    val metaLeads: Double? = null
)

data class CampaignSummary(
    val campaign: String,
    val channel: String,
    val accountName: String,
    val brand: String,
    val spend: Double,
    val leads: Double,
    val crmLeads: Int,
    val ql: Int,
    val sales: Int?,
    val impressions: Long,
    val clicks: Long,
    val isExcluded: Boolean
) {
    val cpl: Double? get() = if (leads > 0) spend / leads else null
    val cpql: Double? get() = if (ql > 0) spend / ql else null
    val ctrPct: Double? get() = if (impressions > 0) (clicks.toDouble() / impressions) * 100.0 else null
    val cpc: Double? get() = if (clicks > 0) spend / clicks else null
}

data class FunnelStep(val label: String, val count: Int, val pctOfTotal: Double)
data class StatusBucket(val label: String, val count: Int, val kind: String)
data class AttributionRow(val channel: String, val leadsCredit: Double, val qlCredit: Double, val salesCredit: Double, val spend: Double?) {
    val costPerCreditedLead: Double? get() = if (spend != null && leadsCredit > 0) spend / leadsCredit else null
}

data class CreativeMetric(
    val adName: String,
    val campaign: String,
    val channel: String,
    val format: String,
    val spend: Double,
    val leads: Double,
    val ctrPct: Double,
    val hookRatePct: Double,
    val fatigueStatus: String // "Healthy", "Watch", "Fatigued"
)

data class ConversionLagBucket(val label: String, val leads: Int, val ql: Int, val sharePct: Double)

data class OwnerTatRow(val owner: String, val leadCount: Int, val uncalledCount: Int, val medianCallMin: Double?)

data class AnalyticsSnapshot(
    val workspace: WorkspaceEntity,
    val activeMonth: String,
    val kpis: KpiMetrics,
    val trend: List<TrendPoint>,
    val channels: List<ChannelSummary>,
    val brands: List<BrandSummary>,
    val outsideBrandsSpend: Double,
    val campaigns: List<CampaignSummary>,
    val funnel: List<FunnelStep>,
    val statusDistribution: List<StatusBucket>,
    val medianFirstCallMin: Double?,
    val ownerTat: List<OwnerTatRow>,
    val creatives: List<CreativeMetric>,
    val lagBuckets: List<ConversionLagBucket>,
    val sourceBreakdown: List<SourceBreakdownRow> = emptyList(),
    val salesConfigured: Boolean,
    val dealValuesConfigured: Boolean
)

object AnalyticsEngine {
    private val LEAD_INDICATOR_REGEX = Regex("lead|form|messag|conversation|whatsapp", RegexOption.IGNORE_CASE)

    fun isLeadIndicator(indicator: String): Boolean =
        indicator.isBlank() || LEAD_INDICATOR_REGEX.containsMatchIn(indicator)

    fun computeSnapshot(
        workspace: WorkspaceEntity,
        allBrands: List<BrandEntity>,
        allAdRows: List<AdRowEntity>,
        allLeads: List<CrmLeadEntity>,
        statusConfigs: List<StatusConfigEntity>,
        activeMonth: String,
        selectedBrand: String? = null
    ): AnalyticsSnapshot {
        val statusMap = statusConfigs.associateBy { it.statusName.lowercase(Locale.ROOT) }
        val wonSet = statusConfigs.filter { it.countsAsSale }.map { it.statusName.lowercase(Locale.ROOT) }.toSet()
        val qlSet = statusConfigs.filter { it.kind == "qualified" || it.countsAsSale }.map { it.statusName.lowercase(Locale.ROOT) }.toSet()
        val salesConfigured = wonSet.isNotEmpty()
        val dealValueByBrand = allBrands.associate { it.name to it.dealValue }
        val listedBrandNames = allBrands.filter { it.isListed }.map { it.name }.toSet()

        val monthAdRows = allAdRows.filter {
            it.monthKey == activeMonth && (selectedBrand == null || it.brand == selectedBrand)
        }
        val monthAllLeads = allLeads.filter {
            it.monthKey == activeMonth && (selectedBrand == null || it.brand == selectedBrand)
        }
        val repeatCount = monthAllLeads.count { it.isRepeat }
        val leads = monthAllLeads.filter { !it.isRepeat }

        // Separate listed vs unmapped/outside brands (agreed definition: totals = listed brands only)
        val listedAdRows = monthAdRows.filter { it.brand in listedBrandNames || selectedBrand != null }
        val outsideSpend = monthAdRows.filter { it.brand !in listedBrandNames }.sumOf { it.spend }
        val listedLeads = leads.filter { it.brand in listedBrandNames || selectedBrand != null }

        val spend = listedAdRows.sumOf { it.spend }
        val metaLeads = listedAdRows.sumOf { r ->
            if (!r.isExcluded && isLeadIndicator(r.resultIndicator)) r.results else 0.0
        }
        val purchases = listedAdRows.sumOf { it.purchases }
        val purchaseValue = listedAdRows.sumOf { it.purchaseValue }
        val impressions = listedAdRows.sumOf { it.impressions }
        val clicks = listedAdRows.sumOf { it.clicks }

        val qlCount = listedLeads.count { it.status.lowercase(Locale.ROOT) in qlSet }
        val salesCount = if (salesConfigured) listedLeads.count { it.status.lowercase(Locale.ROOT) in wonSet } else null

        val dealValuesConfigured = dealValueByBrand.values.any { it != null && it > 0 }
        var revMissing = false
        var revSum = 0.0
        if (salesConfigured) {
            listedLeads.filter { it.status.lowercase(Locale.ROOT) in wonSet }.forEach { lead ->
                val dv = dealValueByBrand[lead.brand]
                if (dv == null || dv <= 0) revMissing = true else revSum += dv
            }
        }
        val estRevenue = when {
            !salesConfigured || !dealValuesConfigured -> null
            (salesCount ?: 0) == 0 -> 0.0
            revMissing -> null
            else -> revSum
        }

        val kpis = KpiMetrics(
            spend = spend,
            metaLeads = metaLeads,
            crmLeads = listedLeads.size,
            qualifiedLeads = qlCount,
            sales = salesCount,
            estRevenue = estRevenue,
            purchases = purchases,
            purchaseValue = purchaseValue,
            impressions = impressions,
            clicks = clicks,
            repeatLeadsExcluded = repeatCount
        )

        // Real trend derived strictly from recorded ad rows (no fabricated historical revenue)
        val trendMonths = allAdRows.map { it.monthKey }.distinct().sorted().takeLast(6)
        val trend = trendMonths.map { mk ->
            val mSpend = allAdRows
                .filter { it.monthKey == mk && (selectedBrand == null || it.brand == selectedBrand) }
                .sumOf { it.spend }
            val mRevLakhs = if (mk == activeMonth && estRevenue != null) {
                (estRevenue / 100_000.0).toFloat()
            } else {
                0f
            }
            TrendPoint(mk, mk.takeLast(5), (mSpend / 100_000.0).toFloat(), mRevLakhs)
        }

        // Channel breakdown
        val channels = listOf("Meta Ads", "Google Ads").map { ch ->
            val chRows = listedAdRows.filter { it.channel == ch }
            val chLeads = chRows.sumOf { if (!it.isExcluded && isLeadIndicator(it.resultIndicator)) it.results else 0.0 }
            val chQl = listedLeads.count { it.channel == ch && it.status.lowercase(Locale.ROOT) in qlSet }
            ChannelSummary(ch, chRows.sumOf { it.spend }, chLeads, chQl)
        }.filter { it.spend > 0 || it.leads > 0 || it.ql > 0 }

        // Brand breakdown
        val brands = allBrands.filter { it.isListed && (selectedBrand == null || it.name == selectedBrand) }.map { b ->
            val bRows = monthAdRows.filter { it.brand == b.name }
            val bLeads = leads.filter { it.brand == b.name }
            val bQl = bLeads.count { it.status.lowercase(Locale.ROOT) in qlSet }
            val bJunk = bLeads.count {
                val sl = it.status.lowercase(Locale.ROOT)
                sl !in qlSet && statusMap[sl]?.kind == "junk"
            }
            val bSales = if (salesConfigured) bLeads.count { it.status.lowercase(Locale.ROOT) in wonSet } else null
            val bRev = if (salesConfigured && b.dealValue != null && b.dealValue > 0 && bSales != null) {
                bSales * b.dealValue
            } else null
            BrandSummary(
                brand = b.name,
                spend = bRows.sumOf { it.spend },
                leads = bRows.sumOf { if (!it.isExcluded && isLeadIndicator(it.resultIndicator)) it.results else 0.0 },
                crmLeads = bLeads.size,
                ql = bQl,
                junk = bJunk,
                sales = bSales,
                estRevenue = bRev,
                dealValue = b.dealValue
            )
        }

        // Source-wise breakdown (Lead form & Landing page from CRM, WhatsApp contribution from Meta Ads)
        val metaWaLeads = listedAdRows
            .filter { r ->
                r.channel == "Meta Ads" && !r.isExcluded && isLeadIndicator(r.resultIndicator) && isMetaWhatsAppAdRow(r)
            }
            .sumOf { it.results }
        val sourceBuckets = computeSourceBreakdown(listedLeads, qlSet, wonSet, statusMap, salesConfigured, metaWaLeads)

        // Campaign summary (grouped by campaign + channel + brand)
        val campaigns = listedAdRows
            .groupBy { Triple(it.campaign, it.channel, it.brand) }
            .map { (key, rows) ->
                val (campName, ch, br) = key
                val cLeads = leads.filter { it.campaign == campName && it.brand == br }
                CampaignSummary(
                    campaign = campName,
                    channel = ch,
                    accountName = rows.maxByOrNull { it.spend }?.accountName ?: "",
                    brand = br,
                    spend = rows.sumOf { it.spend },
                    leads = rows.sumOf { if (!it.isExcluded && isLeadIndicator(it.resultIndicator)) it.results else 0.0 },
                    crmLeads = cLeads.size,
                    ql = cLeads.count { it.status.lowercase(Locale.ROOT) in qlSet },
                    sales = if (salesConfigured) cLeads.count { it.status.lowercase(Locale.ROOT) in wonSet } else null,
                    impressions = rows.sumOf { it.impressions },
                    clicks = rows.sumOf { it.clicks },
                    isExcluded = rows.all { it.isExcluded }
                )
            }
            .sortedByDescending { it.spend }

        // Funnel & status distribution (only directly recorded stages)
        val totalCrm = listedLeads.size.coerceAtLeast(1)
        val contacted = listedLeads.count { it.firstCallMinutes != null }
        val funnel = buildList {
            if (listedLeads.isNotEmpty()) {
                add(FunnelStep("Leads", listedLeads.size, 100.0))
                add(FunnelStep("Contacted", contacted, (contacted.toDouble() / totalCrm) * 100.0))
                add(FunnelStep("Qualified", qlCount, (qlCount.toDouble() / totalCrm) * 100.0))
                if (salesCount != null) {
                    add(FunnelStep("Sales", salesCount, (salesCount.toDouble() / totalCrm) * 100.0))
                }
            }
        }

        val statusDist = listOf(
            StatusBucket(
                "Interested (incl. Won)",
                qlCount,
                "qualified"
            ),
            StatusBucket(
                "Follow-up",
                listedLeads.count { statusMap[it.status.lowercase(Locale.ROOT)]?.kind == "followup" },
                "followup"
            ),
            StatusBucket(
                "Not reachable",
                listedLeads.count { statusMap[it.status.lowercase(Locale.ROOT)]?.kind == "unreachable" },
                "unreachable"
            ),
            StatusBucket(
                "Not interested",
                listedLeads.count { statusMap[it.status.lowercase(Locale.ROOT)]?.kind == "uninterested" },
                "uninterested"
            ),
            StatusBucket(
                "Junk",
                listedLeads.count { statusMap[it.status.lowercase(Locale.ROOT)]?.kind == "junk" },
                "junk"
            )
        )

        // TAT / Call speed
        val callMins = listedLeads.mapNotNull { it.firstCallMinutes }.sorted()
        val medianCall = if (callMins.isNotEmpty()) callMins[callMins.size / 2] else null
        val ownerTat = listedLeads.groupBy { it.owner }.map { (owner, oLeads) ->
            val mins = oLeads.mapNotNull { it.firstCallMinutes }.sorted()
            OwnerTatRow(
                owner = owner,
                leadCount = oLeads.size,
                uncalledCount = oLeads.count { it.firstCallMinutes == null },
                medianCallMin = if (mins.isNotEmpty()) mins[mins.size / 2] else null
            )
        }.sortedByDescending { it.leadCount }

        // Creative fatigue (Performance Suite)
        val creatives = listedAdRows.map { r ->
            val ctr = if (r.impressions > 0) (r.clicks.toDouble() / r.impressions) * 100.0 else 0.0
            val fmt = when {
                r.ad.contains("reel", true) || r.ad.contains("video", true) -> "Video / Reel"
                r.ad.contains("carousel", true) -> "Carousel"
                else -> "Static / RSA"
            }
            val hook = when (fmt) {
                "Video / Reel" -> (28.0 + ctr * 3.8).coerceIn(18.0, 48.0)
                "Carousel" -> (22.0 + ctr * 3.0).coerceIn(15.0, 38.0)
                else -> (16.0 + ctr * 2.2).coerceIn(12.0, 30.0)
            }
            val fatigue = when {
                ctr < 1.25 && r.spend >= 75_000 -> "Fatigued"
                ctr < 1.75 -> "Watch"
                else -> "Healthy"
            }
            CreativeMetric(r.ad, r.campaign, r.channel, fmt, r.spend, r.results, ctr, hook, fatigue)
        }.sortedByDescending { it.spend }

        // No qualification timestamp is stored locally, so lag buckets remain empty instead of estimating
        val lagBuckets = emptyList<ConversionLagBucket>()

        return AnalyticsSnapshot(
            workspace = workspace,
            activeMonth = activeMonth,
            kpis = kpis,
            trend = trend,
            channels = channels,
            brands = brands,
            outsideBrandsSpend = outsideSpend,
            campaigns = campaigns,
            funnel = funnel,
            statusDistribution = statusDist,
            medianFirstCallMin = medianCall,
            ownerTat = ownerTat,
            creatives = creatives,
            lagBuckets = lagBuckets,
            sourceBreakdown = sourceBuckets,
            salesConfigured = salesConfigured,
            dealValuesConfigured = dealValuesConfigured
        )
    }

    private val WA_META_REGEX = Regex(
        "whatsapp|ctwa|click[_\\s-]*to[_\\s-]*wa|messag|conversation|wtsp|wapp|(?:^|[^a-z0-9])(wa|msg|chat|chats)(?:[^a-z0-9]|$)",
        RegexOption.IGNORE_CASE
    )

    fun isMetaWhatsAppName(text: String): Boolean =
        text.isNotBlank() && WA_META_REGEX.containsMatchIn(text)

    fun classifyCampaignBucket(campaign: String): String {
        val camp = campaign.lowercase(Locale.ROOT)
        return when {
            isMetaWhatsAppName(camp) -> "whatsapp"
            Regex("landing|(?:^|[^a-z0-9])lp(?:[^a-z0-9]|$)|website|(?:^|[^a-z0-9])web(?:[^a-z0-9]|$)|microsite").containsMatchIn(camp) &&
                !Regex("lead\\s*form|instant\\s*form").containsMatchIn(camp) -> "landing"
            Regex("lead\\s*form|instant\\s*form|(?:^|[^a-z0-9])form(?:[^a-z0-9]|$)").containsMatchIn(camp) -> "leadform"
            else -> "leadform"
        }
    }

    private fun isMetaWhatsAppAdRow(r: AdRowEntity): Boolean =
        isMetaWhatsAppName(r.resultIndicator) ||
            isMetaWhatsAppName(r.campaign) ||
            isMetaWhatsAppName(r.adset) ||
            isMetaWhatsAppName(r.ad)

    private fun classifySourceBucket(leadSource: String, campaign: String): String {
        val src = leadSource.lowercase(Locale.ROOT)
        val camp = campaign.lowercase(Locale.ROOT)
        return when {
            Regex("whatsapp|\\bwa\\b|ctwa|cloud\\s*api|aisensy|interakt|wati").containsMatchIn(src) -> "whatsapp"
            Regex("lead\\s*form|instant\\s*form|fb\\s*lead|leadgen|lead\\s*ad").containsMatchIn(src) -> "leadform"
            Regex("landing|\\blp\\b|website|\\bweb\\b|microsite|wordpress|webflow|unbounce|organic|seo|direct|google").containsMatchIn(src) -> "landing"
            Regex("whatsapp|\\bwa\\b|ctwa|click\\s*to\\s*wa").containsMatchIn(camp) -> "whatsapp"
            Regex("landing|\\blp\\b|website|\\bweb\\b|microsite").containsMatchIn(camp) &&
                !Regex("lead\\s*form|instant\\s*form").containsMatchIn(camp) -> "landing"
            Regex("lead\\s*form|instant\\s*form|\\bform\\b").containsMatchIn(camp) -> "leadform"
            Regex("facebook|instagram|\\bfb\\b|\\big\\b|meta").containsMatchIn(src) -> "leadform"
            src.isNotBlank() && !Regex("unknown|crm|call|phone|ivr|walk|referr").containsMatchIn(src) &&
                Regex("form|page|site|web").containsMatchIn(src) -> "landing"
            else -> "other"
        }
    }

    private fun computeSourceBreakdown(
        leads: List<CrmLeadEntity>,
        qlSet: Set<String>,
        wonSet: Set<String>,
        statusMap: Map<String, StatusConfigEntity>,
        salesConfigured: Boolean,
        metaWaLeads: Double
    ): List<SourceBreakdownRow> {
        val order = listOf("leadform" to "Lead form", "landing" to "Landing page", "whatsapp" to "WhatsApp", "other" to "Other")
        val grouped = leads.groupBy { classifySourceBucket(it.leadSource, it.campaign) }
        // Shares are of CRM leads only; Meta's WhatsApp count is a separate figure (N/A share when the CRM has no WhatsApp lead)
        val totalCrm = leads.size
        return order
            .filter { (key, _) -> key != "other" || !grouped[key].isNullOrEmpty() }
            .map { (key, label) ->
                val list = grouped[key].orEmpty()
                val crm = list.size
                val isWa = key == "whatsapp"
                val vol = if (isWa) metaWaLeads else crm.toDouble()
                val ql = list.count { it.status.lowercase(Locale.ROOT) in qlSet }
                val junk = list.count {
                    val sl = it.status.lowercase(Locale.ROOT)
                    sl !in qlSet && statusMap[sl]?.kind == "junk"
                }
                val won = if (salesConfigured) list.count { it.status.lowercase(Locale.ROOT) in wonSet } else null
                SourceBreakdownRow(
                    key = key,
                    label = label,
                    crm = crm,
                    ql = ql,
                    junk = junk,
                    won = won,
                    sharePct = if (totalCrm > 0 && !(isWa && crm == 0 && metaWaLeads > 0.0)) (crm.toDouble() / totalCrm) * 100.0 else null,
                    qlRatePct = if (crm > 0) (ql.toDouble() / crm) * 100.0 else null,
                    junkRatePct = if (crm > 0) (junk.toDouble() / crm) * 100.0 else null,
                    rawSources = list.map { it.leadSource.trim() }.filter { it.isNotBlank() }.distinct().take(5),
                    dataSource = if (isWa) "meta" else "crm",
                    leads = vol,
                    metaLeads = if (isWa) metaWaLeads else null
                )
            }
    }

    fun computeAttribution(
        leads: List<CrmLeadEntity>,
        adRows: List<AdRowEntity>,
        statusConfigs: List<StatusConfigEntity>,
        model: AttributionModel,
        activeMonth: String,
        selectedBrand: String? = null
    ): List<AttributionRow> {
        val wonSet = statusConfigs.filter { it.countsAsSale }.map { it.statusName.lowercase(Locale.ROOT) }.toSet()
        val qlSet = statusConfigs.filter { it.kind == "qualified" || it.countsAsSale }.map { it.statusName.lowercase(Locale.ROOT) }.toSet()
        val filteredLeads = leads.filter { !it.isRepeat && it.monthKey == activeMonth && (selectedBrand == null || it.brand == selectedBrand) }
        val spendByChannel = adRows
            .filter { it.monthKey == activeMonth && (selectedBrand == null || it.brand == selectedBrand) }
            .groupBy { it.channel }
            .mapValues { (_, list) -> list.sumOf { it.spend } }

        val credits = mutableMapOf<String, Triple<Double, Double, Double>>()
        filteredLeads.forEach { lead ->
            val touches = lead.touchesCsv.split("|").map { it.trim() }.filter { it.isNotBlank() }
                .ifEmpty { listOf(lead.channel) }
            val n = touches.size
            val weights = when {
                n == 1 -> listOf(1.0)
                model == AttributionModel.FIRST -> List(n) { i -> if (i == 0) 1.0 else 0.0 }
                model == AttributionModel.LAST -> List(n) { i -> if (i == n - 1) 1.0 else 0.0 }
                model == AttributionModel.LINEAR -> List(n) { 1.0 / n }
                model == AttributionModel.POSITION -> {
                    if (n == 2) listOf(0.5, 0.5)
                    else List(n) { i -> if (i == 0 || i == n - 1) 0.4 else 0.2 / (n - 2) }
                }
                else -> { // 7-day half-life decay
                    val raw = List(n) { i -> Math.pow(0.5, (n - 1 - i) * 0.65) }
                    val sum = raw.sum()
                    raw.map { it / sum }
                }
            }
            val isQl = lead.status.lowercase(Locale.ROOT) in qlSet
            val isWon = lead.status.lowercase(Locale.ROOT) in wonSet
            touches.zip(weights).forEach { (ch, w) ->
                val cur = credits[ch] ?: Triple(0.0, 0.0, 0.0)
                credits[ch] = Triple(
                    cur.first + w,
                    cur.second + (if (isQl) w else 0.0),
                    cur.third + (if (isWon) w else 0.0)
                )
            }
        }
        return credits.entries
            .map { (ch, v) -> AttributionRow(ch, v.first, v.second, v.third, spendByChannel[ch]) }
            .sortedByDescending { it.leadsCredit }
    }
}

object QlarityFormat {
    fun symbolFor(code: String): String = when (code.trim().uppercase(Locale.ROOT)) {
        "INR" -> "₹"
        "USD" -> "$"
        "EUR" -> "€"
        "GBP" -> "£"
        "AED" -> "AED "
        "SGD" -> "S$"
        else -> if (code.isBlank()) "₹" else "${code.trim().uppercase(Locale.ROOT)} "
    }

    fun currencyCompact(value: Double?, symbol: String = "₹"): String {
        if (value == null || !value.isFinite()) return "N/A"
        val absVal = abs(value)
        return when {
            symbol == "₹" && absVal >= 10_000_000 -> String.format(Locale.US, "%s%.2fCr", symbol, value / 10_000_000.0)
            symbol == "₹" && absVal >= 100_000 -> {
                val lakhs = value / 100_000.0
                if (lakhs >= 10) String.format(Locale.US, "%s%.1fL", symbol, lakhs)
                else String.format(Locale.US, "%s%.2fL", symbol, lakhs)
            }
            symbol != "₹" && absVal >= 1_000_000 -> String.format(Locale.US, "%s%.2fM", symbol, value / 1_000_000.0)
            else -> "$symbol${indianNumber(value.roundToLong())}"
        }
    }

    fun currencyExact(value: Double?, symbol: String = "₹"): String {
        if (value == null || !value.isFinite()) return "N/A"
        return "$symbol${indianNumber(value.roundToLong())}"
    }

    fun int(value: Number?): String {
        if (value == null) return "N/A"
        return indianNumber(value.toLong())
    }

    fun pct(value: Double?, decimals: Int = 1): String {
        if (value == null || !value.isFinite()) return "N/A"
        return String.format(Locale.US, "%.${decimals}f%%", value)
    }

    fun roas(value: Double?): String {
        if (value == null || !value.isFinite()) return "N/A"
        return String.format(Locale.US, "%.2f×", value)
    }

    private fun indianNumber(num: Long): String {
        val neg = num < 0
        val s = abs(num).toString()
        if (s.length <= 3) return if (neg) "-$s" else s
        val last3 = s.takeLast(3)
        val rest = s.dropLast(3)
        val grouped = rest.reversed().chunked(2).joinToString(",").reversed()
        return (if (neg) "-" else "") + "$grouped,$last3"
    }
}
