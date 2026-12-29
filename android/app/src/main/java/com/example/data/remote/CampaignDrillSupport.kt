package com.example.data.remote

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.time.LocalDate
import java.util.Locale

data class LiveAdBreakdownRow(
    val level: String, // "adset" or "ad"
    val campaign: String,
    val adset: String,
    val ad: String = "",
    val adCount: Int = 0,
    val spend: Double = 0.0,
    val metaLeads: Double = 0.0,
    val crm: Int = 0,
    val ql: Int = 0,
    val junk: Int = 0,
    val won: Int? = null,
    val impressions: Long = 0L,
    val clicks: Long = 0L,
    val cpl: Double? = null,
    val cpql: Double? = null,
    val qlRate: Double? = null,
    val junkRate: Double? = null,
    val ctr: Double? = null,
    val costPerSale: Double? = null,
    val estRevenue: Double? = null
)

data class LiveDrillResult(
    val from: String,
    val to: String,
    val campaign: String,
    val adset: String?,
    val level: String, // "adset" or "ad"
    val salesConfigured: Boolean,
    val total: LiveAdBreakdownRow?,
    val rows: List<LiveAdBreakdownRow>
)

internal object CampaignDrillSupport {

    private val QL_POS_DEF = listOf(
        "qualified", "interested", "details shared", "shared details", "site visit",
        "visit scheduled", "visit done", "meeting", "discussion scheduled", "proposal",
        "negotiation", "token", "payment", "booked", "booking", "converted",
        "closed won", "won", "hot", "ready to invest", "agreement"
    )
    private val QL_NEG_DEF = listOf(
        "not interested", "not qualified", "unqualified", "disqualified", "lost",
        "junk", "invalid", "wrong", "duplicate", "spam", "fake", "not reachable",
        "unreachable", "no response", "dnd", "rejected", "cold", "dead",
        "not eligible", "below budget", "low budget", "no budget", "not connected"
    )
    private val LEAD_IND_RE = Regex("lead|form|messag|conversation|whatsapp", RegexOption.IGNORE_CASE)

    fun enc(value: String): String = URLEncoder.encode(value, "UTF-8").replace("+", "%20")

    fun parseDrillResult(o: JSONObject): LiveDrillResult {
        val level = o.optString("level").ifBlank { "adset" }
        val adsetRaw = if (o.has("adset") && !o.isNull("adset")) o.optString("adset") else null
        val rowsArr = o.optJSONArray("rows")
        val rows = if (rowsArr == null) emptyList() else (0 until rowsArr.length()).mapNotNull { i ->
            rowsArr.optJSONObject(i)?.let { parseRow(it, level) }
        }
        val total = o.optJSONObject("total")?.let { parseRow(it, level) }
        return LiveDrillResult(
            from = o.optString("from"),
            to = o.optString("to"),
            campaign = o.optString("campaign"),
            adset = adsetRaw,
            level = level,
            salesConfigured = o.optBoolean("salesConfigured", false),
            total = total,
            rows = rows
        )
    }

    private fun parseRow(o: JSONObject, fallbackLevel: String): LiveAdBreakdownRow {
        fun num(k: String): Double? =
            if (!o.has(k) || o.isNull(k)) null else o.optDouble(k).takeIf { !it.isNaN() && !it.isInfinite() }
        fun str(k: String): String = if (o.has(k) && !o.isNull(k)) o.optString(k) else ""
        return LiveAdBreakdownRow(
            level = str("level").ifBlank { fallbackLevel },
            campaign = str("campaign"),
            adset = str("adset"),
            ad = str("ad"),
            adCount = o.optInt("adCount", 0),
            spend = num("spend") ?: 0.0,
            metaLeads = num("metaLeads") ?: 0.0,
            crm = o.optInt("crm", 0),
            ql = o.optInt("ql", 0),
            junk = o.optInt("junk", 0),
            won = num("won")?.toInt(),
            impressions = o.optLong("imp", 0L),
            clicks = o.optLong("clicks", 0L),
            cpl = num("cpl"),
            cpql = num("cpql"),
            qlRate = num("qlRate"),
            junkRate = num("junkRate"),
            ctr = num("ctr"),
            costPerSale = num("costPerSale"),
            estRevenue = num("estRevenue")
        )
    }

    /**
     * Direct PostgREST fallback scoped by x-org-id RLS when the live server hasn't been redeployed
     * with /api/suite?op=campaign-drill yet. Uses Qlarity's exact status and ratio definitions.
     */
    suspend fun fetchFallback(
        apiUrl: String,
        headers: Map<String, String>,
        from: String,
        to: String,
        campaign: String,
        adset: String?,
        brand: String?,
        getJson: suspend (String, Map<String, String>) -> Any?
    ): LiveDrillResult = coroutineScope {
        val nextDay = runCatching { LocalDate.parse(to).plusDays(1).toString() }.getOrDefault(to)
        val campEnc = enc(campaign)
        val level = if (adset != null) "ad" else "adset"
        val targetCampKey = normKey(campaign)
        val targetAdsetKey = if (adset != null) {
            if (normKey(adset) == "(not set)") "" else normKey(adset)
        } else null

        suspend fun fetchPaged(baseQuery: String): List<JSONObject> {
            val out = ArrayList<JSONObject>()
            val pageSize = 1000
            var offset = 0
            while (offset < 25_000) {
                val arr = getJson("$baseQuery&limit=$pageSize&offset=$offset", headers) as? JSONArray ?: break
                for (i in 0 until arr.length()) arr.optJSONObject(i)?.let(out::add)
                if (arr.length() < pageSize) break
                offset += pageSize
            }
            return out
        }

        val settingsDeferred = async(Dispatchers.IO) {
            runCatching {
                val arr = getJson("$apiUrl/rest/v1/org_settings?select=settings", headers) as? JSONArray
                arr?.optJSONObject(0)?.optJSONObject("settings")
            }.getOrNull()
        }
        val metaDeferred = async(Dispatchers.IO) {
            fetchPaged(
                "$apiUrl/rest/v1/meta_ad_rows?select=brand,campaign,adset,ad,day,spend,results,result_indicator,impressions,clicks" +
                    "&campaign=eq.$campEnc&day=gte.$from&day_end=lte.$to&order=id"
            )
        }
        val leadsDeferred = async(Dispatchers.IO) {
            fetchPaged(
                "$apiUrl/rest/v1/crm_leads?select=lead_id,created_on,campaign,adset,ad,status,brand,is_ql,prev_lead" +
                    "&campaign=eq.$campEnc&created_on=gte.$from&created_on=lt.$nextDay&prev_lead=is.null&order=lead_id"
            )
        }

        val settings = settingsDeferred.await()
        val meta = metaDeferred.await()
        val leads = leadsDeferred.await()

        val excluded = jsonStringSet(settings?.optJSONArray("excludedCampaigns"))
        val wonSet = jsonStringSet(settings?.optJSONArray("wonStatuses"))
        val wonOn = wonSet.isNotEmpty()
        val dealValues = settings?.optJSONObject("dealValue")
        val valueOn = dealValues != null && dealValues.keys().asSequence().any { dealValues.optDouble(it, 0.0) > 0.0 }
        val kindOf = buildStatusKinder(settings)
        val brandOf = buildBrander(settings)

        class Acc(val adsetLabel: String, val adLabel: String) {
            var spend = 0.0
            var metaLeads = 0.0
            var imp = 0L
            var clicks = 0L
            var crm = 0
            var ql = 0
            var junk = 0
            var won = 0
            var rev = 0.0
            var revMissing = false
            val ads = HashSet<String>()
        }

        val buckets = LinkedHashMap<String, Acc>()
        val totalAcc = Acc(if (adset != null) labelOf(adset) else "", "")
        fun bucket(key: String, aSetLabel: String, adLabel: String): Acc =
            buckets.getOrPut(key) { Acc(aSetLabel, adLabel) }

        meta.forEach { r ->
            if (normKey(r.optString("campaign")) != targetCampKey) return@forEach
            val b = r.optString("brand").ifBlank { brandOf(r.optString("campaign")) }
            if (!brand.isNullOrBlank() && brand != b) return@forEach
            val ind = r.optString("result_indicator")
            val isLead = ind.isBlank() || LEAD_IND_RE.containsMatchIn(ind)
            val leadCnt = if (isLead && targetCampKey !in excluded) r.optDouble("results", 0.0).takeIf { it.isFinite() } ?: 0.0 else 0.0
            val sp = r.optDouble("spend", 0.0).takeIf { it.isFinite() } ?: 0.0
            val imp = r.optLong("impressions", 0L)
            val clk = r.optLong("clicks", 0L)
            val rAdset = r.optString("adset")
            val rAd = r.optString("ad")
            val acc = if (level == "ad") {
                if (normKey(rAdset) != targetAdsetKey) return@forEach
                bucket(normKey(rAd), labelOf(adset.orEmpty()), labelOf(rAd))
            } else {
                val a = bucket(normKey(rAdset), labelOf(rAdset), "")
                clean(rAd).takeIf { it.isNotEmpty() }?.let { a.ads.add(it.lowercase(Locale.ROOT)) }
                a
            }
            listOf(totalAcc, acc).forEach {
                it.spend += sp
                it.metaLeads += leadCnt
                it.imp += imp
                it.clicks += clk
            }
        }

        leads.forEach { l ->
            if (normKey(l.optString("campaign")) != targetCampKey) return@forEach
            val b = l.optString("brand").ifBlank { brandOf(l.optString("campaign")) }
            if (!brand.isNullOrBlank() && brand != b) return@forEach
            val st = l.optString("status")
            val k = kindOf(st)
            val isQl = k == "ql"
            val isJunk = !isQl && k == "junk"
            val isWon = wonOn && normKey(st) in wonSet
            val dv = if (isWon) dealValues?.optDouble(b, 0.0)?.takeIf { it.isFinite() && it > 0.0 } else null
            val lAdset = l.optString("adset")
            val lAd = l.optString("ad")
            val acc = if (level == "ad") {
                if (normKey(lAdset) != targetAdsetKey) return@forEach
                bucket(normKey(lAd), labelOf(adset.orEmpty()), labelOf(lAd))
            } else {
                val a = bucket(normKey(lAdset), labelOf(lAdset), "")
                clean(lAd).takeIf { it.isNotEmpty() }?.let { a.ads.add(it.lowercase(Locale.ROOT)) }
                a
            }
            listOf(totalAcc, acc).forEach {
                it.crm++
                if (isQl) it.ql++
                if (isJunk) it.junk++
                if (isWon) {
                    it.won++
                    if (dv == null) it.revMissing = true else it.rev += dv
                }
            }
        }

        fun finish(a: Acc): LiveAdBreakdownRow {
            val estRev = if (valueOn && wonOn) {
                when {
                    a.won == 0 -> 0.0
                    a.revMissing -> null
                    else -> a.rev
                }
            } else null
            return LiveAdBreakdownRow(
                level = level,
                campaign = campaign,
                adset = a.adsetLabel,
                ad = a.adLabel,
                adCount = a.ads.size,
                spend = a.spend,
                metaLeads = a.metaLeads,
                crm = a.crm,
                ql = a.ql,
                junk = a.junk,
                won = if (wonOn) a.won else null,
                impressions = a.imp,
                clicks = a.clicks,
                cpl = if (a.metaLeads > 0.0) a.spend / a.metaLeads else null,
                cpql = if (a.ql > 0) a.spend / a.ql else null,
                qlRate = if (a.crm > 0) a.ql.toDouble() / a.crm else null,
                junkRate = if (a.crm > 0) a.junk.toDouble() / a.crm else null,
                ctr = if (a.imp > 0L) a.clicks.toDouble() / a.imp else null,
                costPerSale = if (wonOn && a.won > 0) a.spend / a.won else null,
                estRevenue = estRev
            )
        }

        val rows = buckets.values
            .map(::finish)
            .filter { it.spend > 0.0 || it.metaLeads > 0.0 || it.crm > 0 }
            .sortedWith(compareByDescending<LiveAdBreakdownRow> { it.spend }.thenByDescending { it.crm })

        LiveDrillResult(
            from = from,
            to = to,
            campaign = campaign,
            adset = if (adset != null) labelOf(adset) else null,
            level = level,
            salesConfigured = wonOn,
            total = finish(totalAcc),
            rows = rows
        )
    }

    private fun clean(v: String?): String = (v ?: "").replace(Regex("\\s+"), " ").trim()
    private fun normKey(v: String?): String = clean(v).lowercase(Locale.ROOT)
    private fun labelOf(v: String?): String = clean(v).ifBlank { "(Not set)" }

    private fun jsonStringSet(arr: JSONArray?): Set<String> {
        if (arr == null) return emptySet()
        return (0 until arr.length()).mapNotNull { normKey(arr.optString(it)).takeIf { s -> s.isNotEmpty() } }.toSet()
    }

    private fun jsonStringList(arr: JSONArray?, fallback: List<String>): List<String> {
        if (arr == null) return fallback
        return (0 until arr.length()).mapNotNull { arr.optString(it).lowercase(Locale.ROOT).takeIf { s -> s.isNotBlank() } }
    }

    private fun buildBrander(settings: JSONObject?): (String) -> String {
        val kws = settings?.optJSONArray("keywords") ?: return { "Unmapped" }
        val pairs = ArrayList<Pair<String, String>>()
        for (i in 0 until kws.length()) {
            val pair = kws.optJSONArray(i) ?: continue
            val kw = pair.optString(0).lowercase(Locale.ROOT)
            val br = pair.optString(1)
            if (kw.isNotBlank() && br.isNotBlank()) pairs.add(kw to br)
        }
        return { text ->
            val low = text.lowercase(Locale.ROOT)
            pairs.firstOrNull { low.contains(it.first) }?.second ?: "Unmapped"
        }
    }

    private fun buildStatusKinder(settings: JSONObject?): (String) -> String {
        val ovObj = settings?.optJSONObject("qlOverride")
        val pos = jsonStringList(settings?.optJSONArray("qlPos"), QL_POS_DEF)
        val negArr = settings?.optJSONArray("qlNeg")
        val neg = jsonStringList(negArr, QL_NEG_DEF)
        val negJunk = if (neg.isNotEmpty()) neg else QL_NEG_DEF
        val exact = jsonStringSet(settings?.optJSONArray("qlStatuses"))
        val memo = HashMap<String, String>()
        fun hit(list: List<String>, l: String, ln: String): Boolean =
            list.any { w -> l.contains(w) || ln.contains(w.replace(Regex("[-_]+"), " ")) }

        return { status ->
            if (status.isBlank() || status == "(no status)") "other"
            else {
                val l = status.lowercase(Locale.ROOT)
                memo.getOrPut(l) {
                    val ln = l.replace(Regex("[-_]+"), " ")
                    val ov = ovObj?.optString(l).orEmpty()
                    when {
                        ov == "Junk" -> "junk"
                        ov == "QL" -> "ql"
                        ov != "Not QL" && !hit(neg, l, ln) && (hit(pos, l, ln) || l.trim() in exact) -> "ql"
                        hit(negJunk, l, ln) -> "junk"
                        else -> "other"
                    }
                }
            }
        }
    }
}
