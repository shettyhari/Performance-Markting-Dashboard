package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.remote.LiveDashboard
import com.example.data.remote.LiveStats
import com.example.data.remote.LiveStatus
import com.example.data.remote.LiveWorkspace
import com.example.ui.LivePhase
import com.example.ui.LiveRange
import com.example.ui.LiveUiState
import com.example.ui.components.KpiTile
import com.example.ui.components.LiveFilterControls
import com.example.ui.components.QlarityCard
import com.example.ui.components.SectionHeader
import com.example.ui.components.SparklineChart
import com.example.ui.theme.AmberDark
import com.example.ui.theme.MetaBlue
import com.example.ui.theme.QlarityThemeExtras
import java.text.NumberFormat
import java.time.Duration
import java.time.OffsetDateTime
import java.util.Locale

/*
 * The live dashboard: your workspace's real figures from www.getqlarity.online, with the website's definitions
 * (Meta spend and leads from Meta, CRM leads by created day, qualified / junk from each lead's current status,
 * totals = your listed brands only, N/A when a figure can't be worked out).
 */
@Composable
fun LiveScreen(
    state: LiveUiState,
    onSignIn: (String, String) -> Unit,
    onPickWorkspace: (LiveWorkspace) -> Unit,
    onChangeWorkspace: () -> Unit,
    onSelectRange: (LiveRange) -> Unit,
    onSelectCustomRange: (String, String) -> Unit,
    onSelectBrand: (String?) -> Unit,
    onRefresh: () -> Unit,
    onSignOut: () -> Unit
) {
    when (state.phase) {
        LivePhase.SIGNED_OUT -> SignInPanel(state, onSignIn)
        LivePhase.PICK_WORKSPACE -> WorkspacePicker(state, onPickWorkspace, onSignOut)
        LivePhase.READY -> LiveDashboardView(state, onChangeWorkspace, onSelectRange, onSelectCustomRange, onSelectBrand, onRefresh, onSignOut)
    }
}

/* ---------------- sign in ---------------- */

@Composable
private fun SignInPanel(state: LiveUiState, onSignIn: (String, String) -> Unit) {
    val sem = QlarityThemeExtras.semantic
    var email by rememberSaveable { mutableStateOf(state.email) }
    var password by remember { mutableStateOf("") }
    var show by remember { mutableStateOf(false) }
    Box(modifier = Modifier.fillMaxSize().padding(16.dp), contentAlignment = Alignment.TopCenter) {
        QlarityCard(modifier = Modifier.widthIn(max = 440.dp).fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Sign in to your workspace", style = MaterialTheme.typography.titleLarge)
                Text(
                    "Use your Qlarity login from www.getqlarity.online. You'll see your workspace's real Meta and CRM figures here.",
                    style = MaterialTheme.typography.bodySmall, color = sem.muted
                )
                OutlinedTextField(
                    value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                    modifier = Modifier.fillMaxWidth().testTag("live_email")
                )
                OutlinedTextField(
                    value = password, onValueChange = { password = it }, label = { Text("Password") }, singleLine = true,
                    visualTransformation = if (show) VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                    trailingIcon = { TextButton(onClick = { show = !show }) { Text(if (show) "Hide" else "Show") } },
                    modifier = Modifier.fillMaxWidth().testTag("live_password")
                )
                if (state.error != null) Text(state.error, color = sem.bad, style = MaterialTheme.typography.bodySmall)
                Button(
                    onClick = { onSignIn(email, password) },
                    enabled = !state.busy,
                    modifier = Modifier.fillMaxWidth().testTag("live_sign_in")
                ) {
                    if (state.busy) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    else Text("Sign in")
                }
                Text(
                    "Forgot your password? Reset it on the website's sign-in page. Your sign-in stays on this phone only.",
                    style = MaterialTheme.typography.labelSmall, color = sem.muted
                )
            }
        }
    }
}

/* ---------------- workspace picker ---------------- */

@Composable
private fun WorkspacePicker(state: LiveUiState, onPick: (LiveWorkspace) -> Unit, onSignOut: () -> Unit) {
    val sem = QlarityThemeExtras.semantic
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            SectionHeader(
                title = "Choose a workspace",
                subtitle = "Signed in as ${state.email}",
                trailing = { TextButton(onClick = onSignOut) { Text("Sign out") } }
            )
        }
        if (state.busy) item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
        if (state.error != null) item { Text(state.error, color = sem.bad, style = MaterialTheme.typography.bodySmall) }
        items(state.workspaces, key = { it.id }) { ws ->
            QlarityCard(modifier = Modifier.fillMaxWidth().testTag("live_ws_${ws.id}"), onClick = { onPick(ws) }) {
                Column {
                    Text(ws.name, style = MaterialTheme.typography.titleMedium)
                    Text(
                        listOf(ws.role.replaceFirstChar { it.uppercase() }, ws.plan, if (ws.planExpired) "plan ended (read-only)" else "")
                            .filter { it.isNotBlank() }.joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall, color = sem.muted
                    )
                }
            }
        }
    }
}

/* ---------------- dashboard ---------------- */

@Composable
private fun LiveDashboardView(
    state: LiveUiState,
    onChangeWorkspace: () -> Unit,
    onSelectRange: (LiveRange) -> Unit,
    onSelectCustomRange: (String, String) -> Unit,
    onSelectBrand: (String?) -> Unit,
    onRefresh: () -> Unit,
    onSignOut: () -> Unit
) {
    val sem = QlarityThemeExtras.semantic
    val uriHandler = LocalUriHandler.current
    val d = state.data
    val fmt = remember(d?.currency ?: state.workspace?.currency) { Fmt(d?.currency ?: state.workspace?.currency ?: "INR") }
    var showAllCampaigns by rememberSaveable { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxSize().testTag("live_dashboard"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        state.workspace?.name ?: d?.workspaceName ?: "Workspace",
                        style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        if (d != null) "Live · ${dayLabel(d.from)} – ${dayLabel(d.to)}" else "Live data",
                        style = MaterialTheme.typography.bodySmall, color = sem.muted
                    )
                }
                IconButton(onClick = onRefresh, enabled = !state.busy) { Icon(Icons.Filled.Refresh, contentDescription = "Refresh") }
                if (state.workspaces.size > 1) IconButton(onClick = onChangeWorkspace) { Icon(Icons.Filled.SwapHoriz, contentDescription = "Change workspace") }
                IconButton(onClick = onSignOut) { Icon(Icons.Filled.Logout, contentDescription = "Sign out") }
            }
        }
        item {
            val brandOptions = remember(d?.listedBrands, d?.brands) {
                when {
                    d == null -> emptyList()
                    d.listedBrands.isNotEmpty() -> d.listedBrands
                    else -> d.brands.map { it.brand }.filter { it.isNotBlank() }
                }
            }
            LiveFilterControls(
                selectedRange = state.range,
                customFrom = state.customFrom,
                customTo = state.customTo,
                activeFrom = d?.from,
                activeTo = d?.to,
                brands = brandOptions,
                selectedBrand = state.brand,
                onSelectRange = onSelectRange,
                onSelectCustomRange = onSelectCustomRange,
                onSelectBrand = onSelectBrand
            )
        }
        if (state.busy) item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
        if (state.error != null) item {
            QlarityCard(modifier = Modifier.fillMaxWidth(), containerColor = sem.badSoft) {
                Column {
                    Text(state.error, color = sem.bad, style = MaterialTheme.typography.bodyMedium)
                    TextButton(onClick = onRefresh) { Text("Try again") }
                }
            }
        }
        if (d == null) {
            if (!state.busy && state.error == null) item { Text("No data yet.", color = sem.muted) }
            return@LazyColumn
        }
        item { SyncLine(d) }
        if (state.updateAvailable && state.latestRelease?.downloadUrl != null) item {
            val rel = state.latestRelease
            QlarityCard(modifier = Modifier.fillMaxWidth(), containerColor = sem.amberSoft) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                        Text("Update available · v${rel.versionName}", style = MaterialTheme.typography.titleSmall, color = sem.amberText)
                        if (rel.releaseNotes.isNotBlank()) {
                            Text(rel.releaseNotes, style = MaterialTheme.typography.labelSmall, color = sem.muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    Button(
                        onClick = { uriHandler.openUri(rel.downloadUrl) },
                        modifier = Modifier.testTag("live_download_update_btn")
                    ) {
                        Text("Update")
                    }
                }
            }
        }
        if (d.readOnly) item {
            Text("This workspace's plan has ended: figures are read-only.", color = sem.warn, style = MaterialTheme.typography.bodySmall)
        }

        /* KPI tiles */
        val t = d.total
        val spendSpark = d.trend.map { it.spend.toFloat() }.takeIf { it.size >= 2 }
        val leadsSpark = d.trend.map { it.metaLeads.toFloat() }.takeIf { it.size >= 2 }
        val cplSpark = d.trend.filter { it.metaLeads > 0.0 }.map { (it.spend / it.metaLeads).toFloat() }.takeIf { it.size >= 2 }
        val tiles = buildList {
            add(LiveKpiData("Meta spend", fmt.money(t.spend), null, spendSpark, AmberDark, "live_kpi_spend"))
            add(LiveKpiData("Meta leads", fmt.int(t.metaLeads), "${fmt.int(t.clicks.toDouble())} link clicks", leadsSpark, MetaBlue, "live_kpi_meta_leads"))
            add(LiveKpiData("CPL", fmt.money(t.cpl), "Spend ÷ Meta leads", cplSpark, sem.amberText, "live_kpi_cpl"))
            add(LiveKpiData("${d.crmName} leads", fmt.int(t.crm.toDouble()), "repeats left out", testTag = "live_kpi_crm_leads"))
            add(LiveKpiData("Qualified", fmt.int(t.ql.toDouble()), "${fmt.pct(t.qlRate)} of CRM leads", testTag = "live_kpi_ql"))
            add(LiveKpiData("Junk", fmt.int(t.junk.toDouble()), "${fmt.pct(t.junkRate)} of CRM leads", testTag = "live_kpi_junk"))
            add(LiveKpiData("Qualified : junk", ratio(t.ql, t.junk), "CPQL ${fmt.money(t.cpql)}", testTag = "live_kpi_q_j"))
            add(LiveKpiData("CTR", fmt.pct(t.ctr, 2), "${fmt.int(t.impressions.toDouble())} impressions", testTag = "live_kpi_ctr"))
            if (d.salesConfigured) {
                add(LiveKpiData("Sales", fmt.int(t.won?.toDouble()), "Cost / sale ${fmt.money(t.costPerSale)}", testTag = "live_kpi_sales"))
                add(LiveKpiData("Est. revenue", fmt.money(t.estRevenue), "estimate", testTag = "live_kpi_est_rev"))
            }
        }
        items(tiles.chunked(2)) { pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                pair.forEach { kpi ->
                    KpiTile(
                        label = kpi.label,
                        value = kpi.value,
                        subtitle = kpi.subtitle,
                        sparkValues = kpi.sparkValues,
                        sparkColor = kpi.sparkColor,
                        modifier = Modifier
                            .weight(1f)
                            .let { m -> if (kpi.testTag != null) m.testTag(kpi.testTag) else m }
                    )
                }
                if (pair.size == 1) Spacer(modifier = Modifier.weight(1f))
            }
        }
        item {
            Text(
                if (state.brand == null) "Totals are your listed brands only." else "Showing ${state.brand} only.",
                style = MaterialTheme.typography.labelSmall, color = sem.muted
            )
        }

        /* daily trend */
        if (d.trend.size >= 2) item {
            QlarityCard(modifier = Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SectionHeader(title = "Day by day", subtitle = "${dayLabel(d.trend.first().day)} – ${dayLabel(d.trend.last().day)}")
                    TrendLine("Meta spend", fmt.money(d.trend.sumOf { it.spend }), d.trend.map { it.spend.toFloat() }, sem.chartSpend)
                    TrendLine("${d.crmName} leads", fmt.int(d.trend.sumOf { it.crm }.toDouble()), d.trend.map { it.crm.toFloat() }, sem.chartRevenue)
                    TrendLine("Qualified", fmt.int(d.trend.sumOf { it.ql }.toDouble()), d.trend.map { it.ql.toFloat() }, sem.good)
                    TrendLine("Junk", fmt.int(d.trend.sumOf { it.junk }.toDouble()), d.trend.map { it.junk.toFloat() }, sem.bad)
                }
            }
        }

        /* brands */
        if (state.brand == null && d.brands.isNotEmpty()) {
            item { SectionHeader(title = "Brands", subtitle = "Qualified (green) and junk (red) share of CRM leads") }
            items(d.brands.sortedByDescending { it.spend }, key = { "b_" + it.brand }) { b -> StatsCard(b.brand, null, b, fmt) }
            val outside = d.outsideListedBrands.filter { it.spend > 0 || it.crm > 0 }
            if (outside.isNotEmpty()) item {
                Text(
                    "Not in your brands (not added to totals): " + outside.sortedByDescending { it.crm }.joinToString(" · ") {
                        "${it.brand} ${fmt.money(it.spend)} spend, ${fmt.int(it.crm.toDouble())} leads"
                    },
                    style = MaterialTheme.typography.labelSmall, color = sem.muted
                )
            }
        }

        /* campaigns */
        if (d.campaigns.isNotEmpty()) {
            item { SectionHeader(title = "Campaigns", subtitle = "${d.campaigns.size} with spend or CRM leads · by spend") }
            val shown = if (showAllCampaigns) d.campaigns else d.campaigns.take(25)
            items(shown, key = { "c_" + it.brand + "|" + it.campaign }) { c -> StatsCard(c.campaign, c.brand, c, fmt) }
            if (d.campaigns.size > 25) item {
                TextButton(onClick = { showAllCampaigns = !showAllCampaigns }, modifier = Modifier.fillMaxWidth()) {
                    Text(if (showAllCampaigns) "Show top 25" else "Show all ${d.campaigns.size} campaigns")
                }
            }
        }

        /* statuses */
        if (d.statuses.isNotEmpty()) item { StatusCard(d.statuses, d.crmName) }

        item { Text(d.definitions, style = MaterialTheme.typography.labelSmall, color = sem.muted) }
    }
}

@Composable
private fun SyncLine(d: LiveDashboard) {
    val sem = QlarityThemeExtras.semantic
    val parts = listOfNotNull(
        d.lastMetaSync?.let { "Meta synced ${ago(it)}" },
        d.lastCrmSync?.let { "${d.crmName} synced ${ago(it)}" }
    )
    if (parts.isNotEmpty()) Text(parts.joinToString(" · "), style = MaterialTheme.typography.labelSmall, color = sem.muted)
}

@Composable
private fun TrendLine(label: String, total: String, values: List<Float>, color: Color) {
    val sem = QlarityThemeExtras.semantic
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.width(118.dp)) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = sem.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(total, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold), maxLines = 1)
        }
        SparklineChart(values = values, color = color, modifier = Modifier.weight(1f).height(32.dp))
    }
}

@Composable
private fun StatsCard(title: String, subtitle: String?, s: LiveStats, fmt: Fmt) {
    val sem = QlarityThemeExtras.semantic
    QlarityCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title.ifBlank { "(no name)" }, style = MaterialTheme.typography.titleSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.labelSmall, color = sem.muted)
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.fillMaxWidth()) {
                Metric("Spend", fmt.money(s.spend), Modifier.weight(1f))
                Metric("Meta leads", fmt.int(s.metaLeads), Modifier.weight(1f))
                Metric("CRM leads", fmt.int(s.crm.toDouble()), Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.fillMaxWidth()) {
                Metric("CPL", fmt.money(s.cpl), Modifier.weight(1f))
                Metric("CPQL", fmt.money(s.cpql), Modifier.weight(1f))
                Metric("Q : J", ratio(s.ql, s.junk), Modifier.weight(1f))
            }
            QualJunkBar(s.ql, s.junk, s.crm, fmt)
        }
    }
}

@Composable
private fun Metric(label: String, value: String, modifier: Modifier) {
    val sem = QlarityThemeExtras.semantic
    Column(modifier = modifier) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = sem.muted, maxLines = 1)
        Text(value, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold), maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Green = qualified, red = junk, grey = everything else, as shares of CRM leads (same bar as the website). */
@Composable
private fun QualJunkBar(ql: Int, junk: Int, crm: Int, fmt: Fmt) {
    val sem = QlarityThemeExtras.semantic
    if (crm <= 0) {
        Text("No CRM leads in this period", style = MaterialTheme.typography.labelSmall, color = sem.muted)
        return
    }
    val other = (crm - ql - junk).coerceAtLeast(0)
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(modifier = Modifier.fillMaxWidth().height(10.dp).clip(RoundedCornerShape(999.dp))) {
            if (ql > 0) Box(Modifier.weight(ql.toFloat()).fillMaxSize().background(sem.good))
            if (junk > 0) Box(Modifier.weight(junk.toFloat()).fillMaxSize().background(sem.bad))
            if (other > 0) Box(Modifier.weight(other.toFloat()).fillMaxSize().background(MaterialTheme.colorScheme.surfaceVariant))
        }
        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
            Text("${fmt.pct(ql.toDouble() / crm)} qualified (${fmt.int(ql.toDouble())})", style = MaterialTheme.typography.labelSmall, color = sem.good)
            Text("${fmt.pct(junk.toDouble() / crm)} junk (${fmt.int(junk.toDouble())})", style = MaterialTheme.typography.labelSmall, color = sem.bad)
        }
    }
}

@Composable
private fun StatusCard(list: List<LiveStatus>, crmName: String) {
    val sem = QlarityThemeExtras.semantic
    val max = (list.maxOfOrNull { it.count } ?: 1).coerceAtLeast(1)
    var showAll by rememberSaveable { mutableStateOf(false) }
    QlarityCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionHeader(title = "$crmName statuses", subtitle = "Green counts as qualified, red as junk")
            (if (showAll) list else list.take(12)).forEach { s ->
                val color = when (s.kind) { "ql" -> sem.good; "junk" -> sem.bad; else -> sem.muted }
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    Text(s.status, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.width(130.dp))
                    Box(modifier = Modifier.weight(1f).height(8.dp).clip(RoundedCornerShape(999.dp)).background(MaterialTheme.colorScheme.surfaceVariant)) {
                        Box(modifier = Modifier.fillMaxWidth((s.count.toFloat() / max).coerceIn(0.02f, 1f)).height(8.dp).clip(RoundedCornerShape(999.dp)).background(color))
                    }
                    Text(NumberFormat.getIntegerInstance().format(s.count), style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 8.dp).width(52.dp))
                }
            }
            if (list.size > 12) TextButton(onClick = { showAll = !showAll }) { Text(if (showAll) "Show fewer" else "Show all ${list.size}") }
            HorizontalDivider(color = sem.border)
            Text("Change which statuses count as qualified or junk on the website (Settings › QL statuses).", style = MaterialTheme.typography.labelSmall, color = sem.muted)
        }
    }
}

/* ---------------- formatting: N/A, never 0, when a figure can't be worked out ---------------- */

private class Fmt(currency: String) {
    private val code = currency.uppercase(Locale.ROOT)
    private val locale: Locale = if (code == "INR") Locale.forLanguageTag("en-IN") else Locale.US
    private val symbol = when (code) {
        "INR" -> "₹"; "USD" -> "$"; "EUR" -> "€"; "GBP" -> "£"; "AED" -> "AED "; "SGD" -> "S$"; "AUD" -> "A$"
        else -> "$code "
    }
    private val whole = NumberFormat.getIntegerInstance(locale)

    fun money(v: Double?): String = if (v == null || v.isNaN()) "N/A" else symbol + whole.format(Math.round(v))
    fun int(v: Double?): String = if (v == null || v.isNaN()) "N/A" else whole.format(Math.round(v))
    fun pct(v: Double?, digits: Int = 1): String =
        if (v == null || v.isNaN()) "N/A" else String.format(Locale.US, "%.${digits}f%%", v * 100)
}

private fun ratio(ql: Int, junk: Int): String =
    if (junk <= 0) "N/A" else String.format(Locale.US, "%.2f : 1", ql.toDouble() / junk)

private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

private fun dayLabel(iso: String): String {
    if (iso.length < 10) return iso
    val m = iso.substring(5, 7).toIntOrNull() ?: return iso
    val day = iso.substring(8, 10).toIntOrNull() ?: return iso
    return "$day ${MONTHS.getOrElse(m - 1) { "" }}"
}

private data class LiveKpiData(
    val label: String,
    val value: String,
    val subtitle: String? = null,
    val sparkValues: List<Float>? = null,
    val sparkColor: Color? = null,
    val testTag: String? = null
)

private fun ago(iso: String): String = try {
    val mins = Duration.between(OffsetDateTime.parse(iso.replace(" ", "T")), OffsetDateTime.now()).toMinutes()
    when {
        mins < 1 -> "just now"
        mins < 60 -> "$mins min ago"
        mins < 48 * 60 -> "${mins / 60} h ago"
        else -> "${mins / 1440} days ago"
    }
} catch (e: Exception) {
    iso.take(16).replace("T", " ")
}
