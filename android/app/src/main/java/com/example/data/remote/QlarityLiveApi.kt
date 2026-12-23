package com.example.data.remote

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/*
 * Live workspace data from the Qlarity website (same server, sign-in and numbers as www.getqlarity.online/app):
 *   POST /api/auth?op=login            {email, password} → {token, user}
 *   GET  /api/config                   → {apiUrl}  (the database API)
 *   POST <apiUrl>/rest/v1/rpc/my_orgs          → the workspaces this login belongs to
 *   GET  /api/suite?op=mobile&days=…   → the dashboard for one workspace (header x-org-id)
 * Only counts and names of brands, campaigns and statuses come back: no lead names, phones or emails.
 */
const val QLARITY_BASE_URL = "https://www.getqlarity.online"

class LiveApiException(message: String, val status: Int = 0) : Exception(message)

data class LiveWorkspace(
    val id: String,
    val name: String,
    val role: String,
    val currency: String,
    val plan: String,
    val planExpired: Boolean
)

data class LiveStats(
    val brand: String,
    val campaign: String,
    val spend: Double,
    val metaLeads: Double,
    val crm: Int,
    val ql: Int,
    val junk: Int,
    val won: Int?,
    val impressions: Long,
    val clicks: Long,
    val cpl: Double?,
    val cpql: Double?,
    val qlRate: Double?,
    val junkRate: Double?,
    val ctr: Double?,
    val costPerSale: Double?,
    val estRevenue: Double?
)

data class LiveTrendPoint(
    val day: String,
    val spend: Double,
    val metaLeads: Double,
    val crm: Int,
    val ql: Int,
    val junk: Int
)

data class LiveStatus(val status: String, val count: Int, val kind: String)

data class LiveSourceStat(
    val key: String,
    val label: String,
    val crm: Int,
    val ql: Int,
    val junk: Int,
    val won: Int?,
    val sharePct: Double?,
    val qlRate: Double?,
    val junkRate: Double?,
    val rawSources: List<String> = emptyList(),
    val dataSource: String = "crm",
    val leads: Double = crm.toDouble(),
    val metaLeads: Double? = null
)

data class LiveBrandSources(
    val brand: String,
    val sources: List<LiveSourceStat>
)

data class LiveFeatures(
    val liveSync: Boolean = true,
    val salesTracking: Boolean = false,
    val aiInsights: Boolean = false,
    val reportBuilder: Boolean = false
)

data class AppReleaseInfo(
    val appName: String,
    val versionCode: Int,
    val versionName: String,
    val apkAvailable: Boolean,
    val downloadUrl: String?,
    val fileSizeBytes: Long?,
    val updatedAt: String?,
    val releaseNotes: String,
    val features: List<String>
)

data class LiveDashboard(
    val workspaceName: String,
    val currency: String,
    val crmName: String,
    val role: String,
    val plan: String,
    val readOnly: Boolean,
    val from: String,
    val to: String,
    val brand: String,
    val listedBrands: List<String>,
    val salesConfigured: Boolean,
    val total: LiveStats,
    val brands: List<LiveStats>,
    val outsideListedBrands: List<LiveStats>,
    val campaigns: List<LiveStats>,
    val trend: List<LiveTrendPoint>,
    val statuses: List<LiveStatus>,
    val sources: List<LiveSourceStat> = emptyList(),
    val sourcesByBrand: List<LiveBrandSources> = emptyList(),
    val lastMetaSync: String?,
    val lastCrmSync: String?,
    val definitions: String,
    val serverVersion: String? = null,
    val serverVersionCode: Int? = null,
    val features: LiveFeatures? = null
)

/** Sign-in kept on this phone only (app-private storage), like the website keeps it in the browser. */
class LiveSessionStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("qlarity_live", Context.MODE_PRIVATE)

    val token: String? get() = prefs.getString("token", null)
    val email: String get() = prefs.getString("email", "") ?: ""
    val workspaceId: String? get() = prefs.getString("org_id", null)

    fun saveLogin(token: String, email: String) {
        prefs.edit().putString("token", token).putString("email", email).remove("org_id").apply()
    }

    fun saveWorkspace(id: String?) {
        prefs.edit().putString("org_id", id).apply()
    }

    fun clear() {
        val keepEmail = email
        prefs.edit().clear().putString("email", keepEmail).apply()
    }
}

class QlarityLiveApi(private val baseUrl: String = QLARITY_BASE_URL) {

    private var apiUrl: String? = null

    suspend fun login(email: String, password: String): String {
        val body = JSONObject().put("email", email.trim()).put("password", password).toString()
        val json = request("$baseUrl/api/auth?op=login", "POST", body)
        val token = (json as? JSONObject)?.optString("token").orEmpty()
        if (token.isBlank()) throw LiveApiException("Sign-in didn't return a session. Try again.")
        return token
    }

    suspend fun workspaces(token: String): List<LiveWorkspace> {
        val api = apiUrl ?: run {
            val cfg = request("$baseUrl/api/config", "GET") as? JSONObject
            val url = cfg?.optString("apiUrl").orEmpty().trimEnd('/')
            if (url.isBlank()) throw LiveApiException("The Qlarity server isn't reachable right now.")
            apiUrl = url
            url
        }
        val arr = request("$api/rest/v1/rpc/my_orgs", "POST", "{}", mapOf("authorization" to "Bearer $token")) as? JSONArray
            ?: return emptyList()
        return (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            LiveWorkspace(
                id = o.optString("id"),
                name = o.str("name").ifBlank { "Workspace" },
                role = o.str("role"),
                currency = o.str("currency").ifBlank { "INR" },
                plan = o.str("plan"),
                planExpired = o.optBoolean("plan_expired", false)
            )
        }.filter { it.id.isNotBlank() }
    }

    suspend fun dashboard(
        token: String,
        workspaceId: String,
        days: Int,
        brand: String?,
        from: String? = null,
        to: String? = null
    ): LiveDashboard {
        val q = StringBuilder("$baseUrl/api/suite?op=mobile")
        if (!from.isNullOrBlank() && !to.isNullOrBlank()) {
            q.append("&from=").append(URLEncoder.encode(from, "UTF-8"))
            q.append("&to=").append(URLEncoder.encode(to, "UTF-8"))
        } else {
            q.append("&days=").append(days)
        }
        if (!brand.isNullOrBlank()) q.append("&brand=").append(URLEncoder.encode(brand, "UTF-8"))
        val json = request(
            q.toString(), "GET", null,
            mapOf("authorization" to "Bearer $token", "x-org-id" to workspaceId)
        ) as? JSONObject ?: throw LiveApiException("The server sent an empty answer.")
        return parseDashboard(json)
    }

    suspend fun appRelease(): AppReleaseInfo {
        val o = request("$baseUrl/api/suite?op=app-version", "GET") as? JSONObject
            ?: throw LiveApiException("Couldn't read update information from Qlarity.")
        val rawUrl = o.str("downloadUrl").ifBlank { null }
        val resolvedUrl = when {
            rawUrl == null -> null
            rawUrl.startsWith("http://", true) || rawUrl.startsWith("https://", true) -> rawUrl
            rawUrl.startsWith("/") -> baseUrl.trimEnd('/') + rawUrl
            else -> null
        }
        val size = if (o.has("fileSizeBytes") && !o.isNull("fileSizeBytes")) o.optLong("fileSizeBytes") else null
        return AppReleaseInfo(
            appName = o.str("appName").ifBlank { "Qlarity" },
            versionCode = o.optInt("versionCode", 1),
            versionName = o.str("versionName").ifBlank { "1.0" },
            apkAvailable = o.optBoolean("apkAvailable", false),
            downloadUrl = resolvedUrl,
            fileSizeBytes = size?.takeIf { it > 0L },
            updatedAt = o.str("updatedAt").ifBlank { null },
            releaseNotes = o.str("releaseNotes"),
            features = o.optJSONArray("features").strings()
        )
    }

    private fun parseDashboard(o: JSONObject): LiveDashboard {
        val ws = o.optJSONObject("workspace") ?: JSONObject()
        val sync = o.optJSONObject("lastSync") ?: JSONObject()
        val feat = o.optJSONObject("features")?.let {
            LiveFeatures(
                liveSync = it.optBoolean("liveSync", true),
                salesTracking = it.optBoolean("salesTracking", false),
                aiInsights = it.optBoolean("aiInsights", false),
                reportBuilder = it.optBoolean("reportBuilder", false)
            )
        }
        val campaigns = o.optJSONArray("campaigns").objects().map(::stats)
        val rawSources = o.optJSONArray("sources").objects().map(::sourceStat)
        val rawSourcesByBrand = o.optJSONArray("sourcesByBrand").objects().map { b ->
            LiveBrandSources(
                brand = b.str("brand"),
                sources = b.optJSONArray("sources").objects().map(::sourceStat)
            )
        }
        val activeBrand = o.str("brand")
        val listedBrands = o.optJSONArray("listedBrands").strings()
        val listedSet = listedBrands.toSet()
        val relevantCampaigns = if (activeBrand.isNotBlank()) {
            campaigns.filter { it.brand == activeBrand }
        } else if (listedSet.isNotEmpty()) {
            campaigns.filter { it.brand in listedSet }
        } else {
            campaigns
        }
        val sources = reconcileMetaWhatsAppSources(rawSources, relevantCampaigns)
        val sourcesByBrand = reconcileSourcesByBrand(rawSourcesByBrand, relevantCampaigns, activeBrand, listedBrands)
        return LiveDashboard(
            workspaceName = ws.str("name"),
            currency = ws.str("currency").ifBlank { "INR" },
            crmName = ws.str("crm").ifBlank { "CRM" },
            role = ws.str("role"),
            plan = ws.str("plan"),
            readOnly = ws.optBoolean("readOnly", false),
            from = o.str("from"),
            to = o.str("to"),
            brand = activeBrand,
            listedBrands = listedBrands,
            salesConfigured = o.optBoolean("salesConfigured", false),
            total = stats(o.optJSONObject("total") ?: JSONObject()),
            brands = o.optJSONArray("brands").objects().map(::stats),
            outsideListedBrands = o.optJSONArray("outsideListedBrands").objects().map(::stats),
            campaigns = campaigns,
            trend = o.optJSONArray("trend").objects().map {
                LiveTrendPoint(
                    day = it.str("period"),
                    spend = it.num("spend") ?: 0.0,
                    metaLeads = it.num("metaLeads") ?: 0.0,
                    crm = it.optInt("crm"),
                    ql = it.optInt("ql"),
                    junk = it.optInt("junk")
                )
            },
            statuses = o.optJSONArray("statuses").objects().map {
                LiveStatus(it.str("status"), it.optInt("n"), it.str("kind"))
            },
            sources = sources,
            sourcesByBrand = sourcesByBrand,
            lastMetaSync = sync.str("meta").ifBlank { null },
            lastCrmSync = sync.str("crm").ifBlank { null },
            definitions = o.str("definitions"),
            serverVersion = o.str("serverVersion").ifBlank { null },
            serverVersionCode = if (o.has("serverVersionCode") && !o.isNull("serverVersionCode")) o.optInt("serverVersionCode") else null,
            features = feat
        )
    }

    private fun reconcileMetaWhatsAppSources(
        serverSources: List<LiveSourceStat>,
        campaigns: List<LiveStats>
    ): List<LiveSourceStat> {
        // Updated backend explicitly marks WhatsApp with dataSource = "meta" and metaLeads (including 0.0)
        val existingWa = serverSources.firstOrNull { it.key == "whatsapp" }
        if (existingWa != null && (existingWa.dataSource == "meta" && existingWa.metaLeads != null)) {
            return serverSources
        }

        val metaWaLeads = campaigns
            .filter { com.example.domain.AnalyticsEngine.isMetaWhatsAppName(it.campaign) }
            .sumOf { it.metaLeads }

        if (serverSources.isNotEmpty()) {
            val baseRows = if (existingWa != null) {
                serverSources
            } else {
                serverSources + LiveSourceStat(
                    key = "whatsapp",
                    label = "WhatsApp",
                    crm = 0,
                    ql = 0,
                    junk = 0,
                    won = null,
                    sharePct = null,
                    qlRate = null,
                    junkRate = null,
                    dataSource = "meta",
                    leads = metaWaLeads,
                    metaLeads = metaWaLeads
                )
            }
            val updated = baseRows.map { row ->
                if (row.key == "whatsapp") {
                    row.copy(
                        dataSource = "meta",
                        leads = metaWaLeads,
                        metaLeads = metaWaLeads
                    )
                } else {
                    row.copy(
                        dataSource = "crm",
                        leads = row.crm.toDouble()
                    )
                }
            }
            val totalVol = updated.sumOf { it.leads }
            return updated.map { row ->
                row.copy(sharePct = if (totalVol > 0.0) row.leads / totalVol else null)
            }
        }

        // Legacy server with no `sources` array at all: derive from campaign rows honestly
        if (campaigns.isEmpty()) return emptyList()
        val buckets = listOf("leadform" to "Lead form", "landing" to "Landing page", "whatsapp" to "WhatsApp")
        val grouped = campaigns.groupBy { com.example.domain.AnalyticsEngine.classifyCampaignBucket(it.campaign) }
        val rows = buckets.map { (key, label) ->
            val list = grouped[key].orEmpty()
            val crm = list.sumOf { it.crm }
            val ql = list.sumOf { it.ql }
            val junk = list.sumOf { it.junk }
            val wonKnown = list.any { it.won != null }
            val won = if (wonKnown) list.sumOf { it.won ?: 0 } else null
            val isWa = key == "whatsapp"
            val vol = if (isWa) metaWaLeads else crm.toDouble()
            LiveSourceStat(
                key = key,
                label = label,
                crm = crm,
                ql = ql,
                junk = junk,
                won = won,
                sharePct = null,
                qlRate = if (crm > 0) ql.toDouble() / crm else null,
                junkRate = if (crm > 0) junk.toDouble() / crm else null,
                rawSources = emptyList(),
                dataSource = if (isWa) "meta" else "crm",
                leads = vol,
                metaLeads = if (isWa) metaWaLeads else null
            )
        }
        val totalVol = rows.sumOf { it.leads }
        return rows.map { row ->
            row.copy(sharePct = if (totalVol > 0.0) row.leads / totalVol else null)
        }
    }

    private fun reconcileSourcesByBrand(
        serverByBrand: List<LiveBrandSources>,
        campaigns: List<LiveStats>,
        activeBrand: String,
        listedBrands: List<String>
    ): List<LiveBrandSources> {
        val campsByBrand = campaigns.groupBy { it.brand }
        if (serverByBrand.isNotEmpty()) {
            val map = serverByBrand.associateBy { it.brand }.toMutableMap()
            // Include any brand that only has Meta WhatsApp campaigns on an older server
            val candidateBrands = if (activeBrand.isNotBlank()) listOf(activeBrand) else listedBrands
            candidateBrands.forEach { b ->
                val bWa = campsByBrand[b].orEmpty()
                    .filter { com.example.domain.AnalyticsEngine.isMetaWhatsAppName(it.campaign) }
                    .sumOf { it.metaLeads }
                if (!map.containsKey(b) && bWa > 0.0) {
                    map[b] = LiveBrandSources(b, emptyList())
                }
            }
            return map.values.map { bs ->
                LiveBrandSources(
                    brand = bs.brand,
                    sources = reconcileMetaWhatsAppSources(bs.sources, campsByBrand[bs.brand].orEmpty())
                )
            }
        }
        val brandOrder = if (activeBrand.isNotBlank()) listOf(activeBrand) else listedBrands
        return brandOrder
            .filter { !campsByBrand[it].isNullOrEmpty() }
            .map { b ->
                LiveBrandSources(
                    brand = b,
                    sources = reconcileMetaWhatsAppSources(emptyList(), campsByBrand[b].orEmpty())
                )
            }
    }

    private fun sourceStat(o: JSONObject): LiveSourceStat {
        val crm = o.optInt("crm")
        val key = o.str("key")
        val metaLeads = o.num("metaLeads")
        val dataSource = o.str("dataSource").ifBlank { if (key == "whatsapp" && metaLeads != null) "meta" else "crm" }
        val leads = o.num("leads") ?: (if (key == "whatsapp" && metaLeads != null) metaLeads else crm.toDouble())
        return LiveSourceStat(
            key = key,
            label = o.str("label").ifBlank { key },
            crm = crm,
            ql = o.optInt("ql"),
            junk = o.optInt("junk"),
            won = o.num("won")?.toInt(),
            sharePct = o.num("sharePct"),
            qlRate = o.num("qlRate"),
            junkRate = o.num("junkRate"),
            rawSources = o.optJSONArray("rawSources").strings(),
            dataSource = dataSource,
            leads = leads,
            metaLeads = metaLeads
        )
    }

    private fun stats(o: JSONObject) = LiveStats(
        brand = o.str("brand"),
        campaign = o.str("campaign"),
        spend = o.num("spend") ?: 0.0,
        metaLeads = o.num("metaLeads") ?: 0.0,
        crm = o.optInt("crm"),
        ql = o.optInt("ql"),
        junk = o.optInt("junk"),
        won = o.num("won")?.toInt(),
        impressions = o.optLong("imp"),
        clicks = o.optLong("clicks"),
        cpl = o.num("cpl"),
        cpql = o.num("cpql"),
        qlRate = o.num("qlRate"),
        junkRate = o.num("junkRate"),
        ctr = o.num("ctr"),
        costPerSale = o.num("costPerSale"),
        estRevenue = o.num("estRevenue")
    )

    /** One HTTP call; answers the parsed JSON, or throws LiveApiException with the server's own error text. */
    private suspend fun request(
        url: String,
        method: String,
        body: String? = null,
        headers: Map<String, String> = emptyMap()
    ): Any? = withContext(Dispatchers.IO) {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method
            c.connectTimeout = 15_000
            c.readTimeout = 70_000
            c.useCaches = false
            c.setRequestProperty("accept", "application/json")
            headers.forEach { (k, v) -> c.setRequestProperty(k, v) }
            if (body != null) {
                c.doOutput = true
                c.setRequestProperty("content-type", "application/json")
                c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val code = c.responseCode
            val stream = if (code >= 400) c.errorStream else c.inputStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val parsed: Any? = try {
                val t = text.trim()
                when {
                    t.startsWith("{") -> JSONObject(t)
                    t.startsWith("[") -> JSONArray(t)
                    else -> null
                }
            } catch (e: Exception) {
                null
            }
            if (code >= 400) {
                val msg = (parsed as? JSONObject)?.let { it.str("error").ifBlank { it.str("message") } }.orEmpty()
                throw LiveApiException(
                    when {
                        msg.isNotBlank() -> msg
                        code == 401 -> "Sign in again."
                        else -> "The server answered $code. Try again in a minute."
                    },
                    code
                )
            }
            parsed
        } catch (e: LiveApiException) {
            throw e
        } catch (e: java.io.IOException) {
            throw LiveApiException("No connection to Qlarity. Check the internet and try again.")
        } finally {
            c.disconnect()
        }
    }
}

private fun JSONObject.str(key: String): String = if (has(key) && !isNull(key)) optString(key) else ""

private fun JSONObject.num(key: String): Double? =
    if (!has(key) || isNull(key)) null else optDouble(key).takeIf { !it.isNaN() && !it.isInfinite() }

private fun JSONArray?.objects(): List<JSONObject> =
    if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

private fun JSONArray?.strings(): List<String> =
    if (this == null) emptyList() else (0 until length()).map { optString(it) }.filter { it.isNotBlank() }
