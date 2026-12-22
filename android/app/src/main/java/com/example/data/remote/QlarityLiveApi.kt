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
    val lastMetaSync: String?,
    val lastCrmSync: String?,
    val definitions: String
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

    suspend fun dashboard(token: String, workspaceId: String, days: Int, brand: String?): LiveDashboard {
        val q = StringBuilder("$baseUrl/api/suite?op=mobile&days=$days")
        if (!brand.isNullOrBlank()) q.append("&brand=").append(URLEncoder.encode(brand, "UTF-8"))
        val json = request(
            q.toString(), "GET", null,
            mapOf("authorization" to "Bearer $token", "x-org-id" to workspaceId)
        ) as? JSONObject ?: throw LiveApiException("The server sent an empty answer.")
        return parseDashboard(json)
    }

    private fun parseDashboard(o: JSONObject): LiveDashboard {
        val ws = o.optJSONObject("workspace") ?: JSONObject()
        val sync = o.optJSONObject("lastSync") ?: JSONObject()
        return LiveDashboard(
            workspaceName = ws.str("name"),
            currency = ws.str("currency").ifBlank { "INR" },
            crmName = ws.str("crm").ifBlank { "CRM" },
            role = ws.str("role"),
            plan = ws.str("plan"),
            readOnly = ws.optBoolean("readOnly", false),
            from = o.str("from"),
            to = o.str("to"),
            brand = o.str("brand"),
            listedBrands = o.optJSONArray("listedBrands").strings(),
            salesConfigured = o.optBoolean("salesConfigured", false),
            total = stats(o.optJSONObject("total") ?: JSONObject()),
            brands = o.optJSONArray("brands").objects().map(::stats),
            outsideListedBrands = o.optJSONArray("outsideListedBrands").objects().map(::stats),
            campaigns = o.optJSONArray("campaigns").objects().map(::stats),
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
            lastMetaSync = sync.str("meta").ifBlank { null },
            lastCrmSync = sync.str("crm").ifBlank { null },
            definitions = o.str("definitions")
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
