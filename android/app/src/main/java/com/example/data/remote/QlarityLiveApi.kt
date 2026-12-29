package com.example.data.remote

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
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

data class LiveTargetSide(
    val leadTarget: Double?,
    val leadAchieved: Double,
    val leadAchPct: Double?,
    val budgetAllocated: Double?,
    val actualSpend: Double,
    val spendPct: Double?,
    val crm: Int,
    val ql: Int,
    val syncPct: Double?,
    val cpl: Double?
)

data class LiveBrandTarget(
    val brand: String,
    val hasTargets: Boolean,
    val monthlyLeadTarget: Double?,
    val monthlyBudget: Double?,
    val targetCpl: Double?,
    val actualMtdCpl: Double?,
    val cplAchPct: Double?,
    val projectedMonthLeads: Double?,
    val leadPacePct: Double?,
    val ftd: LiveTargetSide,
    val mtd: LiveTargetSide
)

data class LiveTargetOutside(
    val ftdSpend: Double,
    val mtdSpend: Double,
    val ftdCrm: Int,
    val mtdCrm: Int,
    val names: List<String>
)

data class LiveTargetReport(
    val month: String,
    val monthStart: String,
    val cutoff: String,
    val daysInMonth: Int,
    val daysElapsed: Int,
    val brand: String,
    val listedBrands: List<String>,
    val updatedAt: String,
    val missingTargetBrands: List<String>,
    val outsideListedBrands: LiveTargetOutside,
    val total: LiveBrandTarget,
    val brands: List<LiveBrandTarget>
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

    /**
     * Fetches real-time MTD & FTD Target vs Achieved report.
     * Uses /api/suite?op=targets when available; if the live backend hasn't been redeployed yet (400/404),
     * reads the real monthly targets directly from org_settings (RLS-scoped) and combines live FTD & MTD data.
     */
    suspend fun targetReport(
        token: String,
        workspaceId: String,
        cutoffDay: String?,
        brand: String?
    ): LiveTargetReport {
        val headers = mapOf("authorization" to "Bearer $token", "x-org-id" to workspaceId)
        val q = StringBuilder("$baseUrl/api/suite?op=targets")
        if (!cutoffDay.isNullOrBlank()) q.append("&day=").append(URLEncoder.encode(cutoffDay, "UTF-8"))
        if (!brand.isNullOrBlank()) q.append("&brand=").append(URLEncoder.encode(brand, "UTF-8"))
        try {
            val json = request(q.toString(), "GET", null, headers) as? JSONObject
                ?: throw LiveApiException("The server sent an empty targets report.")
            return parseTargetReport(json)
        } catch (e: LiveApiException) {
            val isLegacyMissingOp = e.status == 400 || e.status == 404
            if (!isLegacyMissingOp) throw e
        }
        return fetchTargetReportFallback(token, workspaceId, cutoffDay, brand)
    }

    private suspend fun ensureApiUrl(): String {
        apiUrl?.let { return it }
        val cfg = request("$baseUrl/api/config", "GET") as? JSONObject
        val url = cfg?.optString("apiUrl").orEmpty().trimEnd('/')
        if (url.isBlank()) throw LiveApiException("The Qlarity server isn't reachable right now.")
        apiUrl = url
        return url
    }

    private suspend fun fetchTargetReportFallback(
        token: String,
        workspaceId: String,
        cutoffDay: String?,
        brand: String?
    ): LiveTargetReport = coroutineScope {
        val headers = mapOf("authorization" to "Bearer $token", "x-org-id" to workspaceId)
        // Determine cutoff day in workspace time zone by querying today's dashboard first when cutoffDay is blank
        val resolvedCutoff = if (!cutoffDay.isNullOrBlank()) {
            cutoffDay
        } else {
            val td = dashboard(token, workspaceId, 1, brand)
            td.to.ifBlank { java.time.LocalDate.now().toString() }
        }
        val ym = resolvedCutoff.take(7)
        val monthStart = "$ym-01"
        val dateObj = java.time.LocalDate.parse(resolvedCutoff)
        val daysInMonth = dateObj.lengthOfMonth()
        val daysElapsed = dateObj.dayOfMonth.coerceIn(1, daysInMonth)

        val settingsDeferred = async(Dispatchers.IO) {
            runCatching {
                val api = ensureApiUrl()
                val arr = request("$api/rest/v1/org_settings?select=settings", "GET", null, headers) as? JSONArray
                arr?.optJSONObject(0)?.optJSONObject("settings")
            }.getOrNull()
        }
        val ftdDeferred = async(Dispatchers.IO) {
            dashboard(token, workspaceId, 0, brand, from = resolvedCutoff, to = resolvedCutoff)
        }
        val mtdDeferred = async(Dispatchers.IO) {
            dashboard(token, workspaceId, 0, brand, from = monthStart, to = resolvedCutoff)
        }

        val settings = settingsDeferred.await()
        val ftdDash = ftdDeferred.await()
        val mtdDash = mtdDeferred.await()

        val monthTargets = settings
            ?.optJSONObject("report")
            ?.optJSONObject("months")
            ?.optJSONObject(ym)
            ?.optJSONObject("brands")

        val listed = mtdDash.listedBrands.ifEmpty { mtdDash.brands.map { it.brand }.filter { it.isNotBlank() } }
        val selectedBrands = if (!brand.isNullOrBlank()) listOf(brand) else listed
        val ftdByBrand = ftdDash.brands.associateBy { it.brand }
        val mtdByBrand = mtdDash.brands.associateBy { it.brand }

        fun posNum(o: JSONObject?, k: String): Double? =
            o?.num(k)?.takeIf { it > 0.0 }

        fun side(tL: Double?, aL: Double, tB: Double?, aS: Double, crm: Int, ql: Int) = LiveTargetSide(
            leadTarget = tL,
            leadAchieved = aL,
            leadAchPct = if (tL != null && tL > 0.0) aL / tL else null,
            budgetAllocated = tB,
            actualSpend = aS,
            spendPct = if (tB != null && tB > 0.0) aS / tB else null,
            crm = crm,
            ql = ql,
            syncPct = if (aL > 0.0) crm.toDouble() / aL else null,
            cpl = if (aL > 0.0) aS / aL else null
        )

        val rows = selectedBrands.map { b ->
            val tg = monthTargets?.optJSONObject(b)
            val mLeadsT = posNum(tg, "leads")
            val mBudgetT = posNum(tg, "budget")
            val tCpl = posNum(tg, "cpl")
            val f = ftdByBrand[b]
            val m = mtdByBrand[b]
            val ftdLeads = f?.metaLeads ?: 0.0
            val ftdSpend = f?.spend ?: 0.0
            val ftdCrm = f?.crm ?: 0
            val ftdQl = f?.ql ?: 0
            val mtdLeads = m?.metaLeads ?: 0.0
            val mtdSpend = m?.spend ?: 0.0
            val mtdCrm = m?.crm ?: 0
            val mtdQl = m?.ql ?: 0
            val mtdCpl = if (mtdLeads > 0.0) mtdSpend / mtdLeads else null
            val projLeads = (mtdLeads / daysElapsed.toDouble()) * daysInMonth.toDouble()
            LiveBrandTarget(
                brand = b,
                hasTargets = mLeadsT != null || mBudgetT != null || tCpl != null,
                monthlyLeadTarget = mLeadsT,
                monthlyBudget = mBudgetT,
                targetCpl = tCpl,
                actualMtdCpl = mtdCpl,
                cplAchPct = if (tCpl != null && mtdCpl != null && mtdCpl > 0.0) tCpl / mtdCpl else null,
                projectedMonthLeads = projLeads,
                leadPacePct = if (mLeadsT != null && mLeadsT > 0.0) projLeads / mLeadsT else null,
                ftd = side(
                    tL = mLeadsT?.div(daysInMonth),
                    aL = ftdLeads,
                    tB = mBudgetT?.div(daysInMonth),
                    aS = ftdSpend,
                    crm = ftdCrm,
                    ql = ftdQl
                ),
                mtd = side(
                    tL = mLeadsT?.let { (it / daysInMonth) * daysElapsed },
                    aL = mtdLeads,
                    tB = mBudgetT?.let { (it / daysInMonth) * daysElapsed },
                    aS = mtdSpend,
                    crm = mtdCrm,
                    ql = mtdQl
                )
            )
        }.sortedWith(compareByDescending<LiveBrandTarget> { it.mtd.actualSpend }.thenByDescending { it.monthlyLeadTarget ?: 0.0 })

        fun sumOpt(sel: (LiveBrandTarget) -> Double?): Double? {
            var any = false
            var sum = 0.0
            rows.forEach { r ->
                val v = sel(r)
                if (v != null) { sum += v; any = true }
            }
            return if (any) sum else null
        }

        val ftdT = sumOpt { it.ftd.leadTarget }
        val ftdA = rows.sumOf { it.ftd.leadAchieved }
        val ftdAForT = sumOpt { if (it.ftd.leadTarget != null) it.ftd.leadAchieved else null }
        val ftdB = sumOpt { it.ftd.budgetAllocated }
        val ftdS = rows.sumOf { it.ftd.actualSpend }
        val ftdSForB = sumOpt { if (it.ftd.budgetAllocated != null) it.ftd.actualSpend else null }
        val ftdC = rows.sumOf { it.ftd.crm }
        val ftdQ = rows.sumOf { it.ftd.ql }

        val mtdT = sumOpt { it.mtd.leadTarget }
        val mtdA = rows.sumOf { it.mtd.leadAchieved }
        val mtdAForT = sumOpt { if (it.mtd.leadTarget != null) it.mtd.leadAchieved else null }
        val mtdB = sumOpt { it.mtd.budgetAllocated }
        val mtdS = rows.sumOf { it.mtd.actualSpend }
        val mtdSForB = sumOpt { if (it.mtd.budgetAllocated != null) it.mtd.actualSpend else null }
        val mtdC = rows.sumOf { it.mtd.crm }
        val mtdQ = rows.sumOf { it.mtd.ql }

        val mLeadSum = sumOpt { it.monthlyLeadTarget }
        val mBudSum = sumOpt { it.monthlyBudget }
        val tCpls = rows.mapNotNull { it.targetCpl }
        val commonCpl = if (tCpls.isNotEmpty() && tCpls.all { it == tCpls[0] }) tCpls[0] else null
        val totMtdCpl = if (mtdA > 0.0) mtdS / mtdA else null
        val totProj = (mtdA / daysElapsed.toDouble()) * daysInMonth.toDouble()
        // Pace compares like with like: only the brands that have a monthly lead target
        val paceProj = sumOpt { if (it.monthlyLeadTarget != null) it.projectedMonthLeads else null }

        val totalRow = LiveBrandTarget(
            brand = brand?.takeIf { it.isNotBlank() } ?: "Total",
            hasTargets = rows.any { it.hasTargets },
            monthlyLeadTarget = mLeadSum,
            monthlyBudget = mBudSum,
            targetCpl = commonCpl,
            actualMtdCpl = totMtdCpl,
            cplAchPct = if (commonCpl != null && totMtdCpl != null && totMtdCpl > 0.0) commonCpl / totMtdCpl else null,
            projectedMonthLeads = totProj,
            leadPacePct = if (mLeadSum != null && mLeadSum > 0.0 && paceProj != null) paceProj / mLeadSum else null,
            ftd = LiveTargetSide(
                leadTarget = ftdT,
                leadAchieved = ftdA,
                leadAchPct = if (ftdT != null && ftdT > 0.0 && ftdAForT != null) ftdAForT / ftdT else null,
                budgetAllocated = ftdB,
                actualSpend = ftdS,
                spendPct = if (ftdB != null && ftdB > 0.0 && ftdSForB != null) ftdSForB / ftdB else null,
                crm = ftdC,
                ql = ftdQ,
                syncPct = if (ftdA > 0.0) ftdC.toDouble() / ftdA else null,
                cpl = if (ftdA > 0.0) ftdS / ftdA else null
            ),
            mtd = LiveTargetSide(
                leadTarget = mtdT,
                leadAchieved = mtdA,
                leadAchPct = if (mtdT != null && mtdT > 0.0 && mtdAForT != null) mtdAForT / mtdT else null,
                budgetAllocated = mtdB,
                actualSpend = mtdS,
                spendPct = if (mtdB != null && mtdB > 0.0 && mtdSForB != null) mtdSForB / mtdB else null,
                crm = mtdC,
                ql = mtdQ,
                syncPct = if (mtdA > 0.0) mtdC.toDouble() / mtdA else null,
                cpl = totMtdCpl
            )
        )

        val outsideNames = (ftdDash.outsideListedBrands + mtdDash.outsideListedBrands)
            .filter { it.spend > 0 || it.crm > 0 }
            .map { it.brand.ifBlank { "Unmapped" } }
            .distinct()

        LiveTargetReport(
            month = ym,
            monthStart = monthStart,
            cutoff = resolvedCutoff,
            daysInMonth = daysInMonth,
            daysElapsed = daysElapsed,
            brand = brand.orEmpty(),
            listedBrands = listed,
            updatedAt = java.time.Instant.now().toString(),
            missingTargetBrands = rows.filter { !it.hasTargets }.map { it.brand },
            outsideListedBrands = LiveTargetOutside(
                ftdSpend = ftdDash.outsideListedBrands.sumOf { it.spend },
                mtdSpend = mtdDash.outsideListedBrands.sumOf { it.spend },
                ftdCrm = ftdDash.outsideListedBrands.sumOf { it.crm },
                mtdCrm = mtdDash.outsideListedBrands.sumOf { it.crm },
                names = outsideNames
            ),
            total = totalRow,
            brands = rows
        )
    }

    private fun parseTargetReport(o: JSONObject): LiveTargetReport {
        val out = o.optJSONObject("outsideListedBrands") ?: JSONObject()
        return LiveTargetReport(
            month = o.str("month"),
            monthStart = o.str("monthStart"),
            cutoff = o.str("cutoff"),
            daysInMonth = o.optInt("daysInMonth", 30),
            daysElapsed = o.optInt("daysElapsed", 1),
            brand = o.str("brand"),
            listedBrands = o.optJSONArray("listedBrands").strings(),
            updatedAt = o.str("updatedAt"),
            missingTargetBrands = o.optJSONArray("missingTargetBrands").strings(),
            outsideListedBrands = LiveTargetOutside(
                ftdSpend = out.num("ftdSpend") ?: 0.0,
                mtdSpend = out.num("mtdSpend") ?: 0.0,
                ftdCrm = out.optInt("ftdCrm"),
                mtdCrm = out.optInt("mtdCrm"),
                names = out.optJSONArray("names").strings()
            ),
            total = parseBrandTarget(o.optJSONObject("total") ?: JSONObject()),
            brands = o.optJSONArray("brands").objects().map(::parseBrandTarget)
        )
    }

    private fun parseBrandTarget(o: JSONObject) = LiveBrandTarget(
        brand = o.str("brand"),
        hasTargets = o.optBoolean("hasTargets", false),
        monthlyLeadTarget = o.num("monthlyLeadTarget"),
        monthlyBudget = o.num("monthlyBudget"),
        targetCpl = o.num("targetCpl"),
        actualMtdCpl = o.num("actualMtdCpl"),
        cplAchPct = o.num("cplAchPct"),
        projectedMonthLeads = o.num("projectedMonthLeads"),
        leadPacePct = o.num("leadPacePct"),
        ftd = parseTargetSide(o.optJSONObject("ftd") ?: JSONObject()),
        mtd = parseTargetSide(o.optJSONObject("mtd") ?: JSONObject())
    )

    private fun parseTargetSide(o: JSONObject) = LiveTargetSide(
        leadTarget = o.num("leadTarget"),
        leadAchieved = o.num("leadAchieved") ?: 0.0,
        leadAchPct = o.num("leadAchPct"),
        budgetAllocated = o.num("budgetAllocated"),
        actualSpend = o.num("actualSpend") ?: 0.0,
        spendPct = o.num("spendPct"),
        crm = o.optInt("crm"),
        ql = o.optInt("ql"),
        syncPct = o.num("syncPct"),
        cpl = o.num("cpl")
    )

    /**
     * Fetches adset-level (when adset == null) or ad-level (when adset != null) performance & qualification
     * for one campaign. Uses /api/suite?op=campaign-drill when available, falling back seamlessly to
     * RLS-scoped PostgREST queries on meta_ad_rows + crm_leads + org_settings.
     */
    suspend fun campaignDrill(
        token: String,
        workspaceId: String,
        from: String,
        to: String,
        campaign: String,
        adset: String? = null,
        brand: String? = null
    ): LiveDrillResult {
        val headers = mapOf("authorization" to "Bearer $token", "x-org-id" to workspaceId)
        val q = StringBuilder("$baseUrl/api/suite?op=campaign-drill")
            .append("&from=").append(CampaignDrillSupport.enc(from))
            .append("&to=").append(CampaignDrillSupport.enc(to))
            .append("&campaign=").append(CampaignDrillSupport.enc(campaign))
        if (adset != null) q.append("&adset=").append(CampaignDrillSupport.enc(adset))
        if (!brand.isNullOrBlank()) q.append("&brand=").append(CampaignDrillSupport.enc(brand))
        try {
            val json = request(q.toString(), "GET", null, headers) as? JSONObject
                ?: throw LiveApiException("The server sent an empty breakdown.")
            return CampaignDrillSupport.parseDrillResult(json)
        } catch (e: LiveApiException) {
            val isLegacyMissingOp = e.status == 400 || e.status == 404
            if (!isLegacyMissingOp) throw e
        }
        val api = ensureApiUrl()
        return CampaignDrillSupport.fetchFallback(
            apiUrl = api,
            headers = headers,
            from = from,
            to = to,
            campaign = campaign,
            adset = adset,
            brand = brand,
            getJson = { url, hdrs -> request(url, "GET", null, hdrs) }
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

    /** Share = the source's CRM leads ÷ all CRM leads (the web backend's rule). Meta's WhatsApp count never goes into a share;
     *  WhatsApp is N/A when Meta reports conversations but no CRM lead is recognised as WhatsApp. */
    private fun withCrmShares(rows: List<LiveSourceStat>): List<LiveSourceStat> {
        val totalCrm = rows.sumOf { it.crm }
        return rows.map { row ->
            val untracked = row.crm == 0 && (row.metaLeads ?: 0.0) > 0.0
            row.copy(sharePct = if (totalCrm > 0 && !untracked) row.crm.toDouble() / totalCrm else null)
        }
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
            return withCrmShares(updated)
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
        return withCrmShares(rows)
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
