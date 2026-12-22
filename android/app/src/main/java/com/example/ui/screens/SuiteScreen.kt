package com.example.ui.screens

import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.model.AlertIssueEntity
import com.example.data.model.GuardrailActionEntity
import com.example.data.remote.LiveDashboard
import com.example.domain.AnalyticsSnapshot
import com.example.domain.AttributionModel
import com.example.domain.QlarityFormat
import com.example.ui.QlarityUiState
import com.example.ui.components.HorizontalBarRow
import com.example.ui.components.KpiTile
import com.example.ui.components.QlarityCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.QlarityThemeExtras
import java.net.URLEncoder

enum class SuiteTab(val label: String) {
    ATTRIBUTION("Attribution"),
    ALERTS("Alerts"),
    CREATIVES("Creatives"),
    PACING("Pacing"),
    GUARDRAILS("Guardrails"),
    UTM("UTM")
}

@Composable
fun SuiteScreen(
    uiState: QlarityUiState,
    snapshot: AnalyticsSnapshot,
    liveDashboard: LiveDashboard?,
    initialTab: SuiteTab = SuiteTab.ATTRIBUTION,
    onSelectAttributionModel: (AttributionModel) -> Unit,
    onPacingDeltaChange: (Float) -> Unit,
    onUpdateAlertStatus: (AlertIssueEntity, String) -> Unit,
    onToggleGuardrail: (GuardrailActionEntity) -> Unit,
    onGoLive: () -> Unit,
    modifier: Modifier = Modifier
) {
    var activeTab by remember(initialTab) { mutableStateOf(initialTab) }
    val sem = QlarityThemeExtras.semantic
    val sym = if (liveDashboard != null) QlarityFormat.symbolFor(liveDashboard.currency) else snapshot.workspace.currencySymbol

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("suite_screen"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("Growth Suite", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
            Text(
                text = "Attribution, alerts & performance marketing tools",
                style = MaterialTheme.typography.bodySmall,
                color = sem.muted
            )
        }

        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(SuiteTab.entries) { tab ->
                    FilterChip(
                        selected = activeTab == tab,
                        onClick = { activeTab = tab },
                        label = { Text(tab.label) },
                        modifier = Modifier.testTag("suite_tab_${tab.name.lowercase()}")
                    )
                }
            }
        }

        when (activeTab) {
            SuiteTab.ATTRIBUTION -> {
                item {
                    QlarityCard(modifier = Modifier.fillMaxWidth()) {
                        Column {
                            Text("Multi-touch attribution", style = MaterialTheme.typography.titleMedium)
                            Text(
                                text = "Five models across recorded touchpoints",
                                style = MaterialTheme.typography.bodySmall,
                                color = sem.muted
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(AttributionModel.entries) { m ->
                                    FilterChip(
                                        selected = uiState.selectedAttributionModel == m,
                                        onClick = { onSelectAttributionModel(m) },
                                        label = { Text(m.shortLabel) },
                                        modifier = Modifier.testTag("attr_model_${m.name.lowercase()}")
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.height(12.dp))
                            if (uiState.attributionRows.isEmpty()) {
                                Text(
                                    text = "No multi-touch lead paths stored on this device. Connect a live workspace for aggregate stats or add local leads with touchpoints.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = sem.muted
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                Button(onClick = onGoLive, modifier = Modifier.testTag("suite_attr_go_live_btn")) {
                                    Text(stringResource(R.string.empty_go_live))
                                }
                            } else {
                                Text(
                                    text = "Model: ${uiState.selectedAttributionModel.label}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                val maxCredit = (uiState.attributionRows.maxOfOrNull { it.leadsCredit } ?: 1.0).coerceAtLeast(1.0)
                                uiState.attributionRows.forEachIndexed { i, row ->
                                    if (i > 0) HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 8.dp))
                                    Column {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text(row.channel, style = MaterialTheme.typography.titleSmall)
                                            Text(
                                                text = "${String.format("%.1f", row.leadsCredit)} leads · ${String.format("%.1f", row.qlCredit)} QL",
                                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold)
                                            )
                                        }
                                        Spacer(modifier = Modifier.height(4.dp))
                                        HorizontalBarRow(
                                            label = if (row.spend != null) "Cost/lead ${QlarityFormat.currencyExact(row.costPerCreditedLead, sym)}" else "Spend N/A",
                                            valueText = "${String.format("%.1f", row.salesCredit)} won",
                                            fraction = (row.leadsCredit / maxCredit).toFloat(),
                                            barColor = if (row.spend != null) MaterialTheme.colorScheme.primary else sem.amber
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            SuiteTab.ALERTS -> {
                if (uiState.alerts.isEmpty()) {
                    item {
                        QlarityCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("No alerts", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = "Anomaly alerts will appear here once active monitoring rules trigger on synced campaign data.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = sem.muted
                                )
                            }
                        }
                    }
                } else {
                    items(uiState.alerts, key = { it.key }) { alert ->
                        val (sevColor, sevBg) = when (alert.severity) {
                            "critical" -> sem.bad to sem.badSoft
                            "high" -> sem.warn to sem.warnSoft
                            else -> sem.good to sem.goodSoft
                        }
                        QlarityCard {
                            Column {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    StatusPill(alert.severity.uppercase(), sevColor, sevBg)
                                    StatusPill(
                                        alert.status.uppercase(),
                                        if (alert.status == "resolved") sem.good else sem.muted,
                                        MaterialTheme.colorScheme.surfaceVariant
                                    )
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(alert.title, style = MaterialTheme.typography.titleSmall)
                                Text("${alert.brand} · ${alert.campaign}", style = MaterialTheme.typography.labelSmall, color = sem.muted)
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(alert.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                                Spacer(modifier = Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (alert.status != "acknowledged" && alert.status != "resolved") {
                                        OutlinedButton(onClick = { onUpdateAlertStatus(alert, "acknowledged") }) {
                                            Text("Acknowledge")
                                        }
                                    }
                                    if (alert.status != "resolved") {
                                        Button(onClick = { onUpdateAlertStatus(alert, "resolved") }) {
                                            Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text("Resolve")
                                        }
                                    } else {
                                        OutlinedButton(onClick = { onUpdateAlertStatus(alert, "open") }) {
                                            Text("Reopen")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            SuiteTab.CREATIVES -> {
                if (snapshot.creatives.isEmpty()) {
                    item {
                        QlarityCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("No creative rows yet", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = "Add local ad rows in Campaigns to evaluate creative CTR and fatigue here.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = sem.muted
                                )
                            }
                        }
                    }
                } else {
                    items(snapshot.creatives, key = { "${it.adName}|${it.campaign}" }) { c ->
                        val (fColor, fBg) = when (c.fatigueStatus) {
                            "Fatigued" -> sem.bad to sem.badSoft
                            "Watch" -> sem.warn to sem.warnSoft
                            else -> sem.good to sem.goodSoft
                        }
                        QlarityCard {
                            Column {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(c.adName, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text("${c.format} · ${c.campaign}", style = MaterialTheme.typography.labelSmall, color = sem.muted)
                                    }
                                    StatusPill(c.fatigueStatus, fColor, fBg)
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Spend ${QlarityFormat.currencyCompact(c.spend, sym)}", style = MaterialTheme.typography.bodySmall)
                                    Text("CTR ${QlarityFormat.pct(c.ctrPct)}", style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold))
                                    Text("Hook ${QlarityFormat.pct(c.hookRatePct, 0)}", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }

                if (snapshot.lagBuckets.isNotEmpty()) {
                    item {
                        QlarityCard {
                            Column {
                                Text("Conversion lag cohorts", style = MaterialTheme.typography.titleMedium)
                                Text("Days from lead creation to qualification", style = MaterialTheme.typography.bodySmall, color = sem.muted)
                                Spacer(modifier = Modifier.height(10.dp))
                                snapshot.lagBuckets.forEach { bucket ->
                                    HorizontalBarRow(
                                        label = bucket.label,
                                        valueText = "${bucket.sharePct.toInt()}%",
                                        fraction = (bucket.sharePct / 100.0).toFloat(),
                                        barColor = MaterialTheme.colorScheme.secondary,
                                        modifier = Modifier.padding(vertical = 4.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            SuiteTab.PACING -> {
                item {
                    val baseSpend = liveDashboard?.total?.spend ?: snapshot.kpis.spend
                    val baseLeads = liveDashboard?.total?.metaLeads ?: snapshot.kpis.metaLeads
                    val baseQl = (liveDashboard?.total?.ql ?: snapshot.kpis.qualifiedLeads).toDouble()
                    val baseRev = if (liveDashboard != null) liveDashboard.total.estRevenue else snapshot.kpis.estRevenue

                    if (baseSpend <= 0.0) {
                        QlarityCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text("What-If Scale Simulator", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = "Sign in on the Live tab (or add local campaign spend) to run budget scaling scenarios against real spend.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = sem.muted
                                )
                                Button(onClick = onGoLive, modifier = Modifier.testTag("suite_pacing_go_live_btn")) {
                                    Text(stringResource(R.string.empty_go_live))
                                }
                            }
                        }
                    } else {
                        val delta = uiState.pacingDeltaPct
                        val scale = 1.0 + (delta / 100.0)
                        val efficiencyFactor = if (delta > 0) 1.0 / (1.0 + (delta / 350.0)) else 1.0 + (-delta / 500.0)
                        val projSpend = baseSpend * scale
                        val projLeads = baseLeads * scale * efficiencyFactor
                        val projQl = baseQl * scale * efficiencyFactor
                        val projRev = baseRev?.let { it * scale * efficiencyFactor }

                        QlarityCard {
                            Column {
                                Text("What-If Scale Simulator", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = "Adjust budget by ${if (delta >= 0) "+" else ""}${delta.toInt()}% (includes diminishing returns)",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = sem.muted
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                Slider(
                                    value = delta,
                                    onValueChange = onPacingDeltaChange,
                                    valueRange = -40f..100f,
                                    modifier = Modifier.testTag("pacing_slider")
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    KpiTile("Projected Spend", QlarityFormat.currencyCompact(projSpend, sym), modifier = Modifier.weight(1f))
                                    KpiTile("Projected Leads", QlarityFormat.int(projLeads), modifier = Modifier.weight(1f))
                                }
                                Spacer(modifier = Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    KpiTile("Projected QL", QlarityFormat.int(projQl), modifier = Modifier.weight(1f))
                                    KpiTile(
                                        "Projected Rev (est.)",
                                        QlarityFormat.currencyCompact(projRev, sym),
                                        subtitle = if (projSpend > 0 && projRev != null) "ROAS ${QlarityFormat.roas(projRev / projSpend)}" else null,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            SuiteTab.GUARDRAILS -> {
                if (uiState.guardrails.isEmpty()) {
                    item {
                        QlarityCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("No guardrails yet", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = "Actionable optimization guardrails will show up here when issues are detected on your accounts.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = sem.muted
                                )
                            }
                        }
                    }
                } else {
                    items(uiState.guardrails, key = { it.id }) { item ->
                        QlarityCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.Top
                            ) {
                                Checkbox(
                                    checked = item.isChecked,
                                    onCheckedChange = { onToggleGuardrail(item) },
                                    modifier = Modifier.testTag("guardrail_check_${item.id}")
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(item.title, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                        StatusPill(
                                            item.category,
                                            if (item.severity == "high") sem.bad else sem.amberText,
                                            if (item.severity == "high") sem.badSoft else sem.amberSoft
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text("${item.brand} · ${item.campaign}", style = MaterialTheme.typography.labelSmall, color = sem.muted)
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(item.impactNote, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                                }
                            }
                        }
                    }
                }
            }

            SuiteTab.UTM -> {
                item {
                    UtmBuilderCard()
                }
            }
        }
    }
}

@Composable
private fun UtmBuilderCard() {
    val sem = QlarityThemeExtras.semantic
    val clipboard = LocalClipboardManager.current
    var baseUrl by remember { mutableStateOf("") }
    var platform by remember { mutableStateOf("meta") }
    var source by remember { mutableStateOf("facebook") }
    var medium by remember { mutableStateOf("paid_social") }
    var campaign by remember { mutableStateOf("{{campaign.name}}") }
    var content by remember { mutableStateOf("{{ad.name}}") }
    var copied by remember { mutableStateOf(false) }

    val builtUrl = remember(baseUrl, source, medium, campaign, content) {
        val cleanBase = baseUrl.trim()
        if (cleanBase.isEmpty()) "" else {
            val sep = if (cleanBase.contains("?")) "&" else "?"
            fun enc(v: String) = if (v.startsWith("{{") || v.startsWith("{")) v else URLEncoder.encode(v.trim(), "UTF-8")
            "${cleanBase}${sep}utm_source=${enc(source)}&utm_medium=${enc(medium)}&utm_campaign=${enc(campaign)}&utm_content=${enc(content)}"
        }
    }

    QlarityCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("UTM Builder & Tracking Hygiene", style = MaterialTheme.typography.titleMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = platform == "meta",
                    onClick = {
                        platform = "meta"; source = "facebook"; medium = "paid_social"; campaign = "{{campaign.name}}"; content = "{{ad.name}}"
                    },
                    label = { Text("Meta Ads") }
                )
                FilterChip(
                    selected = platform == "google",
                    onClick = {
                        platform = "google"; source = "google"; medium = "cpc"; campaign = "{campaignid}"; content = "{creative}"
                    },
                    label = { Text("Google Ads") }
                )
            }
            OutlinedTextField(
                value = baseUrl,
                onValueChange = { baseUrl = it; copied = false },
                label = { Text("Landing page URL") },
                placeholder = { Text("https://your-site.com/landing") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = source, onValueChange = { source = it; copied = false }, label = { Text("utm_source") }, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(value = medium, onValueChange = { medium = it; copied = false }, label = { Text("utm_medium") }, singleLine = true, modifier = Modifier.weight(1f))
            }
            OutlinedTextField(value = campaign, onValueChange = { campaign = it; copied = false }, label = { Text("utm_campaign") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = content, onValueChange = { content = it; copied = false }, label = { Text("utm_content") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            QlarityCard(containerColor = MaterialTheme.colorScheme.surfaceVariant) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = builtUrl.ifBlank { "Enter a landing page URL to build your UTM link." },
                        style = MaterialTheme.typography.bodySmall,
                        color = if (builtUrl.isBlank()) sem.muted else MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(
                        onClick = {
                            clipboard.setText(AnnotatedString(builtUrl))
                            copied = true
                        },
                        enabled = builtUrl.isNotBlank()
                    ) {
                        Icon(
                            Icons.Filled.ContentCopy,
                            contentDescription = "Copy UTM URL",
                            tint = if (builtUrl.isNotBlank()) MaterialTheme.colorScheme.primary else sem.muted
                        )
                    }
                }
            }
            if (copied) {
                Text("Copied to clipboard", style = MaterialTheme.typography.labelSmall, color = sem.good)
            }
        }
    }
}
