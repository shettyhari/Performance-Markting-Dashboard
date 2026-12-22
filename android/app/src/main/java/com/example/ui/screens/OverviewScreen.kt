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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Analytics
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Insights
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.remote.LiveDashboard
import com.example.domain.AnalyticsSnapshot
import com.example.domain.QlarityFormat
import androidx.compose.material3.LinearProgressIndicator
import com.example.ui.LiveRange
import com.example.ui.LiveUiState
import com.example.ui.QlarityUiState
import com.example.ui.components.BrandDropdown
import com.example.ui.components.GroupedBarChart
import com.example.ui.components.HorizontalBarRow
import com.example.ui.components.KpiTile
import com.example.ui.components.LegendDot
import com.example.ui.components.LiveFilterControls
import com.example.ui.components.QlarityCard
import com.example.ui.components.RevenueVsSpendChart
import com.example.ui.components.SectionHeader
import com.example.ui.components.StatusPill
import com.example.ui.theme.Amber
import com.example.ui.theme.AmberDark
import com.example.ui.theme.MetaBlue
import com.example.ui.theme.Navy
import com.example.ui.theme.NavyLight
import com.example.ui.theme.QlarityThemeExtras

@Composable
fun OverviewScreen(
    uiState: QlarityUiState,
    snapshot: AnalyticsSnapshot,
    liveState: LiveUiState,
    liveDashboard: LiveDashboard?,
    onSelectBrand: (String?) -> Unit,
    onSelectLiveRange: (LiveRange) -> Unit,
    onSelectLiveCustomRange: (String, String) -> Unit,
    onSelectLiveBrand: (String?) -> Unit,
    onOpenAskQlarity: () -> Unit,
    onOpenAlerts: () -> Unit,
    onGoLive: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    val hasLocalData = uiState.adRows.isNotEmpty() || uiState.leads.isNotEmpty()
    val openAlerts = uiState.alerts.count { it.status == "open" }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("overview_screen"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        if (liveDashboard != null) {
            val sym = QlarityFormat.symbolFor(liveDashboard.currency)
            val t = liveDashboard.total
            val spendSpark = liveDashboard.trend.map { it.spend.toFloat() }.takeIf { it.size >= 2 }
            val leadsSpark = liveDashboard.trend.map { it.metaLeads.toFloat() }.takeIf { it.size >= 2 }

            val cplSpark = liveDashboard.trend.filter { it.metaLeads > 0.0 }.map { (it.spend / it.metaLeads).toFloat() }.takeIf { it.size >= 2 }
            val brandOptions = if (liveDashboard.listedBrands.isNotEmpty()) {
                liveDashboard.listedBrands
            } else {
                liveDashboard.brands.map { it.brand }.filter { it.isNotBlank() }
            }

            item {
                HeroBanner(
                    badgeText = stringResource(R.string.live_badge),
                    dateLabel = "${liveDashboard.from} – ${liveDashboard.to}",
                    title = liveDashboard.workspaceName.ifBlank { snapshot.workspace.name },
                    subtitle = "Spend, ${liveDashboard.crmName} leads, qualified pipeline & est. revenue from your live workspace.",
                    secondaryLabel = if (openAlerts > 0) "$openAlerts open alerts" else "Growth Suite",
                    onOpenAskQlarity = onOpenAskQlarity,
                    onSecondaryClick = onOpenAlerts
                )
            }

            item {
                LiveFilterControls(
                    selectedRange = liveState.range,
                    customFrom = liveState.customFrom,
                    customTo = liveState.customTo,
                    activeFrom = liveDashboard.from,
                    activeTo = liveDashboard.to,
                    brands = brandOptions,
                    selectedBrand = liveState.brand,
                    onSelectRange = onSelectLiveRange,
                    onSelectCustomRange = onSelectLiveCustomRange,
                    onSelectBrand = onSelectLiveBrand
                )
            }

            if (liveState.busy) {
                item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
            }

            item {
                SectionHeader(
                    title = "Key metrics",
                    subtitle = if (liveDashboard.brand.isNotBlank()) "Filtered: ${liveDashboard.brand}" else "Live totals · estimates labelled"
                )
            }

            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            label = "Marketing spend",
                            value = QlarityFormat.currencyCompact(t.spend, sym),
                            subtitle = "${liveDashboard.from} – ${liveDashboard.to}",
                            sparkValues = spendSpark,
                            sparkColor = AmberDark,
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "Est. revenue",
                            value = QlarityFormat.currencyCompact(t.estRevenue, sym),
                            subtitle = if (liveDashboard.salesConfigured) "from deal values" else "Not configured",
                            sparkColor = sem.chartRevenue,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            label = "Meta leads",
                            value = QlarityFormat.int(t.metaLeads),
                            subtitle = "${QlarityFormat.int(t.crm)} in ${liveDashboard.crmName}",
                            sparkValues = leadsSpark,
                            sparkColor = MetaBlue,
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "Qualified leads",
                            value = QlarityFormat.int(t.ql),
                            subtitle = "${QlarityFormat.pct(t.qlRate?.times(100.0))} of ${liveDashboard.crmName}",
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            label = "CPL",
                            value = QlarityFormat.currencyExact(t.cpl, sym),
                            subtitle = "Spend ÷ Meta leads",
                            sparkValues = cplSpark,
                            sparkColor = sem.amberText,
                            modifier = Modifier
                                .weight(1f)
                                .testTag("overview_kpi_cpl")
                        )
                        KpiTile(
                            label = "CPQL",
                            value = QlarityFormat.currencyExact(t.cpql, sym),
                            subtitle = "Spend ÷ QL",
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            label = "Junk leads",
                            value = QlarityFormat.int(t.junk),
                            subtitle = "${QlarityFormat.pct(t.junkRate?.times(100.0))} of ${liveDashboard.crmName}",
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "Cost per sale",
                            value = QlarityFormat.currencyExact(t.costPerSale, sym),
                            subtitle = if (liveDashboard.salesConfigured && t.won != null) "${QlarityFormat.int(t.won)} sales" else "Not configured",
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            label = "CTR",
                            value = QlarityFormat.pct(t.ctr?.times(100.0)),
                            subtitle = "${QlarityFormat.int(t.clicks)} clicks",
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "Impressions",
                            value = QlarityFormat.int(t.impressions),
                            subtitle = liveDashboard.crmName,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            if (liveDashboard.brands.isNotEmpty()) {
                item {
                    QlarityCard {
                        Column {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = stringResource(R.string.overview_brand_summary),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    LegendDot(sem.chartRevenue, "Est. rev")
                                    LegendDot(sem.chartSpend, "Spend")
                                }
                            }
                            Spacer(modifier = Modifier.height(12.dp))
                            GroupedBarChart(
                                labels = liveDashboard.brands.map { it.brand.ifBlank { "Unmapped" } },
                                seriesA = liveDashboard.brands.map { ((it.estRevenue ?: 0.0) / 100_000.0).toFloat() },
                                seriesB = liveDashboard.brands.map { (it.spend / 100_000.0).toFloat() },
                                colorA = sem.chartRevenue,
                                colorB = sem.chartSpend
                            )
                            Spacer(modifier = Modifier.height(12.dp))
                            liveDashboard.brands.forEachIndexed { idx, b ->
                                if (idx > 0) HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 8.dp))
                                val roasVal = if (b.estRevenue != null && b.spend > 0) b.estRevenue / b.spend else null
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = b.brand.ifBlank { "Unmapped" },
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            text = "Spend ${QlarityFormat.currencyCompact(b.spend, sym)} · ${QlarityFormat.int(b.ql)} QL · CPQL ${QlarityFormat.currencyExact(b.cpql, sym)}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = sem.muted
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = QlarityFormat.currencyCompact(b.estRevenue, sym),
                                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = "ROAS ${QlarityFormat.roas(roasVal)}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (roasVal != null) sem.good else sem.muted
                                        )
                                    }
                                }
                            }
                            if (liveDashboard.outsideListedBrands.isNotEmpty()) {
                                val outsideSpend = liveDashboard.outsideListedBrands.sumOf { it.spend }
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = "Outside listed brands: ${QlarityFormat.currencyCompact(outsideSpend, sym)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = sem.warn
                                )
                            }
                        }
                    }
                }
            }

            if (liveDashboard.campaigns.isNotEmpty()) {
                item {
                    QlarityCard {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Filled.Campaign, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = stringResource(R.string.overview_acct_qual),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            liveDashboard.campaigns.take(20).forEachIndexed { i, c ->
                                if (i > 0) HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = c.campaign.ifBlank { "Unnamed campaign" },
                                            style = MaterialTheme.typography.titleSmall,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            text = "${c.brand.ifBlank { "Unmapped" }} · ${QlarityFormat.int(c.ql)} QL / ${QlarityFormat.int(c.crm)} ${liveDashboard.crmName}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = sem.muted,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(8.dp))
                                    StatusPill(
                                        text = "CPQL ${QlarityFormat.currencyExact(c.cpql, sym)}",
                                        textColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                        backgroundColor = MaterialTheme.colorScheme.surfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }
            }
        } else if (!hasLocalData) {
            item {
                HeroBanner(
                    badgeText = null,
                    dateLabel = snapshot.activeMonth,
                    title = snapshot.workspace.name,
                    subtitle = "Sign in on the Live tab to load your real ad spend, CRM leads, and qualification metrics.",
                    secondaryLabel = stringResource(R.string.empty_go_live),
                    onOpenAskQlarity = onOpenAskQlarity,
                    onSecondaryClick = onGoLive
                )
            }

            item {
                QlarityCard(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 12.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Insights,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(40.dp)
                        )
                        Text(
                            text = "No workspace data yet",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Connect your Qlarity account on the Live tab to view real metrics, or add entries manually in Campaigns and Leads.",
                            style = MaterialTheme.typography.bodySmall,
                            color = sem.muted
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Button(
                            onClick = onGoLive,
                            modifier = Modifier.testTag("overview_go_live_btn")
                        ) {
                            Text(stringResource(R.string.empty_go_live))
                        }
                    }
                }
            }
        } else {
            val sym = snapshot.workspace.currencySymbol
            val k = snapshot.kpis

            item {
                HeroBanner(
                    badgeText = null,
                    dateLabel = snapshot.activeMonth,
                    title = snapshot.workspace.name,
                    subtitle = "Local entries · Spend, ${snapshot.workspace.crmName} leads, qualified pipeline & est. ROAS.",
                    secondaryLabel = if (openAlerts > 0) "$openAlerts open alerts" else stringResource(R.string.empty_go_live),
                    onOpenAskQlarity = onOpenAskQlarity,
                    onSecondaryClick = if (openAlerts > 0) onOpenAlerts else onGoLive
                )
            }

            if (uiState.brands.isNotEmpty()) {
                item {
                    BrandDropdown(
                        brands = uiState.brands.map { it.name },
                        selectedBrand = uiState.selectedBrand,
                        onSelect = onSelectBrand,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }

            item {
                SectionHeader(
                    title = "Key metrics",
                    subtitle = if (snapshot.brands.size == 1) "Filtered brand totals" else "Local totals · estimates labelled"
                )
            }

            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            label = "Est. revenue",
                            value = QlarityFormat.currencyCompact(k.estRevenue, sym),
                            subtitle = "from deal values",
                            sparkColor = sem.chartRevenue,
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "Marketing spend",
                            value = QlarityFormat.currencyCompact(k.spend, sym),
                            subtitle = "Meta + Google",
                            sparkColor = AmberDark,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            label = "Meta + Google leads",
                            value = QlarityFormat.int(k.metaLeads),
                            subtitle = "${QlarityFormat.int(k.crmLeads)} in CRM",
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "Qualified leads",
                            value = QlarityFormat.int(k.qualifiedLeads),
                            subtitle = "${QlarityFormat.pct(k.qlRatePct)} of CRM",
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            label = "CPL",
                            value = QlarityFormat.currencyExact(k.cpl, sym),
                            subtitle = "Spend ÷ leads",
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "CPQL",
                            value = QlarityFormat.currencyExact(k.cpql, sym),
                            subtitle = "Spend ÷ QL",
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            label = "ROAS (est.)",
                            value = QlarityFormat.roas(k.roas),
                            subtitle = "Est. rev ÷ spend",
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "Cost per sale",
                            value = QlarityFormat.currencyExact(k.costPerSale, sym),
                            subtitle = if (k.sales != null) "${QlarityFormat.int(k.sales)} sales · ${QlarityFormat.pct(k.conversionRatePct)}" else "Tick Sale status",
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            if (snapshot.trend.size >= 2) {
                item {
                    QlarityCard {
                        Column {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text(
                                        text = stringResource(R.string.overview_revenue_vs_spend),
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = "Recorded months ($sym lakh)",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = sem.muted
                                    )
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    LegendDot(sem.chartRevenue, "Est. rev")
                                    LegendDot(sem.chartSpend, "Spend")
                                }
                            }
                            Spacer(modifier = Modifier.height(12.dp))
                            RevenueVsSpendChart(points = snapshot.trend)
                        }
                    }
                }
            }

            if (snapshot.channels.isNotEmpty()) {
                item {
                    QlarityCard {
                        Column {
                            Text(
                                text = stringResource(R.string.overview_channel_perf),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            Row(modifier = Modifier.fillMaxWidth()) {
                                Text("Channel", style = MaterialTheme.typography.labelSmall, color = sem.muted, modifier = Modifier.weight(1.2f))
                                Text("Spend", style = MaterialTheme.typography.labelSmall, color = sem.muted, modifier = Modifier.weight(1f))
                                Text("QL", style = MaterialTheme.typography.labelSmall, color = sem.muted, modifier = Modifier.weight(0.6f))
                                Text("CPQL", style = MaterialTheme.typography.labelSmall, color = sem.muted, modifier = Modifier.weight(0.9f))
                            }
                            HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = sem.border)
                            val maxLeads = (snapshot.channels.maxOfOrNull { it.leads } ?: 1.0).coerceAtLeast(1.0)
                            snapshot.channels.forEach { ch ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = ch.channel,
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.weight(1.2f)
                                    )
                                    Text(QlarityFormat.currencyCompact(ch.spend, sym), style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                                    Text(QlarityFormat.int(ch.ql), style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold), modifier = Modifier.weight(0.6f))
                                    Text(QlarityFormat.currencyExact(ch.cpql, sym), style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold), modifier = Modifier.weight(0.9f))
                                }
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            snapshot.channels.forEach { ch ->
                                HorizontalBarRow(
                                    label = ch.channel,
                                    valueText = QlarityFormat.int(ch.leads),
                                    fraction = (ch.leads / maxLeads).toFloat(),
                                    barColor = if (ch.channel.startsWith("Meta")) MetaBlue else Amber,
                                    modifier = Modifier.padding(vertical = 4.dp)
                                )
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = "Leads by channel · ${k.repeatLeadsExcluded} repeat CRM leads excluded",
                                style = MaterialTheme.typography.labelSmall,
                                color = sem.muted
                            )
                        }
                    }
                }
            }

            if (snapshot.brands.isNotEmpty()) {
                item {
                    QlarityCard {
                        Column {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = stringResource(R.string.overview_brand_summary),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    LegendDot(sem.chartRevenue, "Est. rev")
                                    LegendDot(sem.chartSpend, "Spend")
                                }
                            }
                            Spacer(modifier = Modifier.height(12.dp))
                            GroupedBarChart(
                                labels = snapshot.brands.map { it.brand },
                                seriesA = snapshot.brands.map { ((it.estRevenue ?: 0.0) / 100_000.0).toFloat() },
                                seriesB = snapshot.brands.map { (it.spend / 100_000.0).toFloat() },
                                colorA = sem.chartRevenue,
                                colorB = sem.chartSpend
                            )
                            Spacer(modifier = Modifier.height(12.dp))
                            snapshot.brands.forEachIndexed { idx, b ->
                                if (idx > 0) HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(b.brand, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(
                                            text = "Spend ${QlarityFormat.currencyCompact(b.spend, sym)} · ${QlarityFormat.int(b.ql)} QL · CPQL ${QlarityFormat.currencyExact(b.cpql, sym)}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = sem.muted
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(QlarityFormat.currencyCompact(b.estRevenue, sym), style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold))
                                        Text("ROAS ${QlarityFormat.roas(b.roas)}", style = MaterialTheme.typography.labelSmall, color = if (b.roas != null) sem.good else sem.muted)
                                    }
                                }
                            }
                            if (snapshot.outsideBrandsSpend > 0) {
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = "Unmapped spend outside listed brands: ${QlarityFormat.currencyCompact(snapshot.outsideBrandsSpend, sym)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = sem.warn
                                )
                            }
                        }
                    }
                }
            }

            if (k.purchases > 0) {
                item {
                    val rows = uiState.adRows.filter { it.monthKey == snapshot.activeMonth && it.purchases > 0 }
                    val purchaseCampSpend = if (rows.isEmpty()) null else rows.sumOf { it.spend }
                    QlarityCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Filled.Analytics, contentDescription = null, tint = sem.amberText, modifier = Modifier.size(22.dp))
                                Spacer(modifier = Modifier.width(10.dp))
                                Column {
                                    Text("Meta purchases (separate metric)", style = MaterialTheme.typography.titleSmall)
                                    Text("Never counted inside Meta leads", style = MaterialTheme.typography.labelSmall, color = sem.muted)
                                }
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(
                                    text = "${QlarityFormat.int(k.purchases)} · ${QlarityFormat.currencyCompact(k.purchaseValue, sym)}",
                                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold)
                                )
                                Text(
                                    text = if (purchaseCampSpend != null && purchaseCampSpend > 0) {
                                        "Value/spend ${QlarityFormat.roas(k.purchaseValue / purchaseCampSpend)}"
                                    } else "Tracked separately",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = sem.muted
                                )
                            }
                        }
                    }
                }
            }

            if (snapshot.campaigns.isNotEmpty()) {
                item {
                    QlarityCard {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Filled.Campaign, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = stringResource(R.string.overview_acct_qual),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            snapshot.campaigns.forEachIndexed { i, c ->
                                if (i > 0) HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(c.campaign, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(
                                            text = "${c.accountName} · ${QlarityFormat.int(c.ql)} QL / ${QlarityFormat.int(c.crmLeads)} CRM",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = sem.muted,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(8.dp))
                                    StatusPill(
                                        text = "CPQL ${QlarityFormat.currencyExact(c.cpql, sym)}",
                                        textColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                        backgroundColor = MaterialTheme.colorScheme.surfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HeroBanner(
    badgeText: String?,
    dateLabel: String,
    title: String,
    subtitle: String,
    secondaryLabel: String,
    onOpenAskQlarity: () -> Unit,
    onSecondaryClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(Brush.linearGradient(listOf(Navy, NavyLight)))
            .padding(18.dp)
    ) {
        Column {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (badgeText != null) {
                    StatusPill(text = badgeText, textColor = Navy, backgroundColor = Amber)
                } else {
                    Spacer(modifier = Modifier.width(1.dp))
                }
                Text(
                    text = dateLabel,
                    style = MaterialTheme.typography.labelMedium,
                    color = Color(0xFFD5DEEE)
                )
            }
            Spacer(modifier = Modifier.height(12.dp))
            Text(text = title, style = MaterialTheme.typography.headlineMedium, color = Color.White)
            Spacer(modifier = Modifier.height(4.dp))
            Text(text = subtitle, style = MaterialTheme.typography.bodySmall, color = Color(0xFFA9B6CC))
            Spacer(modifier = Modifier.height(14.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    onClick = onOpenAskQlarity,
                    shape = RoundedCornerShape(12.dp),
                    color = Amber,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("hero_ask_qlarity_btn")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = Navy, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Ask Qlarity", style = MaterialTheme.typography.labelLarge, color = Navy)
                    }
                }
                Surface(
                    onClick = onSecondaryClick,
                    shape = RoundedCornerShape(12.dp),
                    color = Color.White.copy(alpha = 0.12f),
                    modifier = Modifier
                        .weight(1f)
                        .testTag("hero_alerts_btn")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Icon(Icons.Filled.WarningAmber, contentDescription = null, tint = Amber, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(secondaryLabel, style = MaterialTheme.typography.labelLarge, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}
