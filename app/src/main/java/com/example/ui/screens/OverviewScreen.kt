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
import androidx.compose.material.icons.filled.WarningAmber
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
import com.example.domain.AnalyticsSnapshot
import com.example.domain.QlarityFormat
import com.example.ui.QlarityUiState
import com.example.ui.components.BrandFilterRow
import com.example.ui.components.GroupedBarChart
import com.example.ui.components.HorizontalBarRow
import com.example.ui.components.KpiTile
import com.example.ui.components.LegendDot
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
    onSelectBrand: (String?) -> Unit,
    onOpenAskQlarity: () -> Unit,
    onOpenAlerts: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    val sym = snapshot.workspace.currencySymbol
    val k = snapshot.kpis
    val openAlerts = uiState.alerts.count { it.status == "open" }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("overview_screen"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Brand Executive Hero Banner
        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(
                        Brush.linearGradient(listOf(Navy, NavyLight))
                    )
                    .padding(18.dp)
            ) {
                Column {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        StatusPill(
                            text = stringResource(R.string.illustrative_badge),
                            textColor = Navy,
                            backgroundColor = Amber
                        )
                        Text(
                            text = "1 – 30 Nov 2026",
                            style = MaterialTheme.typography.labelMedium,
                            color = Color(0xFFD5DEEE)
                        )
                    }
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        text = snapshot.workspace.name,
                        style = MaterialTheme.typography.headlineMedium,
                        color = Color.White
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "Spend, ${snapshot.workspace.crmName} leads, qualified pipeline & est. ROAS in one view.",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFFA9B6CC)
                    )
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
                                Icon(
                                    imageVector = Icons.Filled.AutoAwesome,
                                    contentDescription = null,
                                    tint = Navy,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = "Ask Qlarity",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = Navy
                                )
                            }
                        }
                        Surface(
                            onClick = onOpenAlerts,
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
                                Icon(
                                    imageVector = Icons.Filled.WarningAmber,
                                    contentDescription = null,
                                    tint = Amber,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = "$openAlerts open alerts",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = Color.White
                                )
                            }
                        }
                    }
                }
            }
        }

        // Brand filter chips
        item {
            BrandFilterRow(
                brands = uiState.brands.map { it.name },
                selectedBrand = uiState.selectedBrand,
                onSelect = onSelectBrand
            )
        }

        // Key KPIs Grid (2x4)
        item {
            SectionHeader(
                title = "Key metrics",
                subtitle = if (snapshot.selectedLabelHint()) "Filtered brand totals" else "Sum of listed brands · estimates labelled"
            )
        }

        item {
            val revSpark = snapshot.trend.map { it.revenueLakhs }
            val spendSpark = snapshot.trend.map { it.spendLakhs }
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiTile(
                        label = "Est. revenue",
                        value = QlarityFormat.currencyCompact(k.estRevenue, sym),
                        delta = if (k.estRevenue != null) "▲ 11.7%" else null,
                        deltaPositive = true,
                        subtitle = "from deal values",
                        sparkValues = revSpark,
                        sparkColor = sem.chartRevenue,
                        modifier = Modifier.weight(1f)
                    )
                    KpiTile(
                        label = "Marketing spend",
                        value = QlarityFormat.currencyCompact(k.spend, sym),
                        delta = "▲ 5.0%",
                        deltaPositive = true,
                        subtitle = "Meta + Google",
                        sparkValues = spendSpark,
                        sparkColor = AmberDark,
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiTile(
                        label = "Meta + Google leads",
                        value = QlarityFormat.int(k.metaLeads),
                        delta = "▲ 8.1%",
                        deltaPositive = true,
                        subtitle = "${QlarityFormat.int(k.crmLeads)} in CRM",
                        modifier = Modifier.weight(1f)
                    )
                    KpiTile(
                        label = "Qualified leads",
                        value = QlarityFormat.int(k.qualifiedLeads),
                        delta = "▲ 13.2%",
                        deltaPositive = true,
                        subtitle = "${QlarityFormat.pct(k.qlRatePct)} of CRM",
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiTile(
                        label = "CPL",
                        value = QlarityFormat.currencyExact(k.cpl, sym),
                        delta = if (k.cpl != null) "▼ 2.9%" else null,
                        deltaPositive = true,
                        subtitle = "Spend ÷ leads",
                        modifier = Modifier.weight(1f)
                    )
                    KpiTile(
                        label = "CPQL",
                        value = QlarityFormat.currencyExact(k.cpql, sym),
                        delta = if (k.cpql != null) "▼ 7.2%" else null,
                        deltaPositive = true,
                        subtitle = "Spend ÷ QL",
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiTile(
                        label = "ROAS (est.)",
                        value = QlarityFormat.roas(k.roas),
                        delta = if (k.roiPct != null) "ROI ${QlarityFormat.pct(k.roiPct, 0)}" else null,
                        deltaPositive = (k.roiPct ?: 0.0) >= 0,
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

        // Revenue vs Spend Trend Chart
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
                                text = "6-month trend ($sym lakh)",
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

        // Channel Performance Card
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
                            Text(
                                text = QlarityFormat.currencyCompact(ch.spend, sym),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                text = QlarityFormat.int(ch.ql),
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                color = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.weight(0.6f)
                            )
                            Text(
                                text = QlarityFormat.currencyExact(ch.cpql, sym),
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                                color = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.weight(0.9f)
                            )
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

        // Brand Summary & Grouped Revenue vs Spend Bar Chart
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
                    if (snapshot.brands.isNotEmpty()) {
                        GroupedBarChart(
                            labels = snapshot.brands.map { it.brand.replace("Brand ", "Br. ") },
                            seriesA = snapshot.brands.map { ((it.estRevenue ?: 0.0) / 100_000.0).toFloat() },
                            seriesB = snapshot.brands.map { (it.spend / 100_000.0).toFloat() },
                            colorA = sem.chartRevenue,
                            colorB = sem.chartSpend
                        )
                    }
                    Spacer(modifier = Modifier.height(12.dp))
                    snapshot.brands.forEachIndexed { idx, b ->
                        if (idx > 0) HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = b.brand,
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
                                    text = "ROAS ${QlarityFormat.roas(b.roas)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = sem.good
                                )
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

        // Meta Purchases (separate from leads per agreed definition)
        if (k.purchases > 0) {
            item {
                val purchaseCampSpend = snapshot.adRowsPurchasesSpendOrNull(uiState)
                QlarityCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                            Icon(
                                imageVector = Icons.Filled.Analytics,
                                contentDescription = null,
                                tint = sem.amberText,
                                modifier = Modifier.size(22.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Column {
                                Text("Meta purchases (separate metric)", style = MaterialTheme.typography.titleSmall)
                                Text(
                                    text = "Never counted inside Meta leads",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = sem.muted
                                )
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

        // Qualification by Account & Campaign Card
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
                        val cpqlVal = c.cpql
                        val cpqlColor = when {
                            cpqlVal == null -> sem.muted
                            cpqlVal <= 1050 -> sem.good
                            cpqlVal <= 1250 -> sem.warn
                            else -> sem.bad
                        }
                        val cpqlBg = when {
                            cpqlVal == null -> MaterialTheme.colorScheme.surfaceVariant
                            cpqlVal <= 1050 -> sem.goodSoft
                            cpqlVal <= 1250 -> sem.warnSoft
                            else -> sem.badSoft
                        }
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
                            StatusPill(
                                text = "CPQL ${QlarityFormat.currencyExact(c.cpql, sym)}",
                                textColor = cpqlColor,
                                backgroundColor = cpqlBg
                            )
                        }
                    }
                }
            }
        }
    }
}

private fun AnalyticsSnapshot.selectedLabelHint(): Boolean = brands.size == 1

private fun AnalyticsSnapshot.adRowsPurchasesSpendOrNull(uiState: QlarityUiState): Double? {
    val rows = uiState.adRows.filter { it.monthKey == activeMonth && it.purchases > 0 }
    return if (rows.isEmpty()) null else rows.sumOf { it.spend }
}
