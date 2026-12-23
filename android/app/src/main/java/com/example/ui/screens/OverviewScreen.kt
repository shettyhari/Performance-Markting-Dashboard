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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Insights
import androidx.compose.material.icons.filled.PieChart
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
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
import com.example.data.remote.LiveStats
import com.example.domain.AnalyticsSnapshot
import com.example.domain.QlarityFormat
import com.example.ui.LiveRange
import com.example.ui.LiveUiState
import com.example.ui.QlarityUiState
import com.example.ui.components.BrandDropdown
import com.example.ui.components.HorizontalBarRow
import com.example.ui.components.LegendDot
import com.example.ui.components.LiveFilterControls
import com.example.ui.components.QlarityCard
import com.example.ui.components.SectionHeader
import com.example.ui.components.StatusPill
import com.example.ui.theme.Amber
import com.example.ui.theme.Navy
import com.example.ui.theme.NavyLight
import com.example.ui.theme.QlarityThemeExtras
import java.util.Locale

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
    onOpenSources: () -> Unit,
    onGoLive: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    val hasLocalData = uiState.adRows.isNotEmpty() || uiState.leads.isNotEmpty()

    val displayedBrands = remember(liveDashboard?.brands, liveState.brand) {
        if (liveDashboard == null) emptyList()
        else liveDashboard.brands
            .filter { liveState.brand.isNullOrBlank() || it.brand == liveState.brand }
            .sortedByDescending { it.spend }
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("overview_screen"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        if (liveDashboard != null) {
            val sym = QlarityFormat.symbolFor(liveDashboard.currency)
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
                    subtitle = "Brand-wise ad spend, CPL, CPQL & ${liveDashboard.crmName} qualification breakdown.",
                    secondaryLabel = "View sources",
                    onOpenAskQlarity = onOpenAskQlarity,
                    onSecondaryClick = onOpenSources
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

            val t = liveDashboard.total
            item {
                TotalsSummaryCard(
                    title = if (liveDashboard.brand.isNotBlank()) liveDashboard.brand else "All listed brands",
                    crmName = liveDashboard.crmName,
                    spend = t.spend,
                    metaLeads = t.metaLeads,
                    cpl = t.cpl,
                    cpql = t.cpql,
                    crm = t.crm,
                    ql = t.ql,
                    junk = t.junk,
                    qlRatePct = t.qlRate?.times(100.0),
                    junkRatePct = t.junkRate?.times(100.0),
                    sym = sym
                )
            }

            if (displayedBrands.size >= 2) {
                item {
                    BrandQualificationChartCard(
                        brands = displayedBrands.map {
                            BrandQualBarItem(
                                name = it.brand.ifBlank { "Unmapped" },
                                qlRatePct = it.qlRate?.times(100.0),
                                ql = it.ql,
                                crm = it.crm,
                                spend = it.spend
                            )
                        },
                        sym = sym
                    )
                }
            }

            item {
                SectionHeader(
                    title = "Brand-wise performance & qualification",
                    subtitle = if (liveDashboard.brand.isNotBlank()) {
                        "Showing ${liveDashboard.brand} only"
                    } else {
                        "${displayedBrands.size} listed brands · sorted by spend"
                    }
                )
            }

            if (displayedBrands.isEmpty()) {
                item {
                    QlarityCard(modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = "No brand performance recorded for this date range.",
                            style = MaterialTheme.typography.bodySmall,
                            color = sem.muted
                        )
                    }
                }
            } else {
                items(displayedBrands, key = { "live_brand_${it.brand}" }) { b ->
                    LiveBrandPerfCard(
                        b = b,
                        crmName = liveDashboard.crmName,
                        salesConfigured = liveDashboard.salesConfigured,
                        sym = sym
                    )
                }
            }

            if (liveState.brand.isNullOrBlank()) {
                val outside = liveDashboard.outsideListedBrands.filter { it.spend > 0 || it.crm > 0 }
                if (outside.isNotEmpty()) {
                    item {
                        Text(
                            text = "Outside listed brands (not added to totals): " +
                                outside.sortedByDescending { it.spend }.joinToString(" · ") {
                                    "${it.brand.ifBlank { "Unmapped" }} ${QlarityFormat.currencyCompact(it.spend, sym)}, ${QlarityFormat.int(it.crm)} leads"
                                },
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.warn
                        )
                    }
                }
            }
        } else if (!hasLocalData) {
            item {
                HeroBanner(
                    badgeText = null,
                    dateLabel = snapshot.activeMonth,
                    title = snapshot.workspace.name,
                    subtitle = "Sign in on the Live tab to load brand-wise performance and lead qualification.",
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
                            text = "Connect your Qlarity account on the Live tab to view brand-wise performance and qualification, or add entries manually.",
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
            val totalJunk = snapshot.brands.sumOf { it.junk }
            val totalJunkRate = if (k.crmLeads > 0) (totalJunk.toDouble() / k.crmLeads) * 100.0 else null
            val sortedBrands = snapshot.brands.sortedByDescending { it.spend }

            item {
                HeroBanner(
                    badgeText = null,
                    dateLabel = snapshot.activeMonth,
                    title = snapshot.workspace.name,
                    subtitle = "Local entries · brand-wise spend, CPL, CPQL & qualification.",
                    secondaryLabel = "View sources",
                    onOpenAskQlarity = onOpenAskQlarity,
                    onSecondaryClick = onOpenSources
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
                TotalsSummaryCard(
                    title = uiState.selectedBrand ?: "All listed brands",
                    crmName = snapshot.workspace.crmName,
                    spend = k.spend,
                    metaLeads = k.metaLeads,
                    cpl = k.cpl,
                    cpql = k.cpql,
                    crm = k.crmLeads,
                    ql = k.qualifiedLeads,
                    junk = totalJunk,
                    qlRatePct = k.qlRatePct,
                    junkRatePct = totalJunkRate,
                    sym = sym
                )
            }

            if (sortedBrands.size >= 2) {
                item {
                    BrandQualificationChartCard(
                        brands = sortedBrands.map {
                            BrandQualBarItem(
                                name = it.brand,
                                qlRatePct = it.qlRatePct,
                                ql = it.ql,
                                crm = it.crmLeads,
                                spend = it.spend
                            )
                        },
                        sym = sym
                    )
                }
            }

            item {
                SectionHeader(
                    title = "Brand-wise performance & qualification",
                    subtitle = if (uiState.selectedBrand != null) {
                        "Showing ${uiState.selectedBrand} only"
                    } else {
                        "${sortedBrands.size} listed brands · sorted by spend"
                    }
                )
            }

            items(sortedBrands, key = { "local_brand_${it.brand}" }) { b ->
                LocalBrandPerfCard(
                    brandName = b.brand,
                    crmName = snapshot.workspace.crmName,
                    spend = b.spend,
                    metaLeads = b.leads,
                    cpl = b.cpl,
                    cpql = b.cpql,
                    crm = b.crmLeads,
                    ql = b.ql,
                    junk = b.junk,
                    sales = b.sales,
                    estRevenue = b.estRevenue,
                    roas = b.roas,
                    salesConfigured = snapshot.salesConfigured,
                    sym = sym
                )
            }

            if (snapshot.outsideBrandsSpend > 0) {
                item {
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

@Composable
private fun TotalsSummaryCard(
    title: String,
    crmName: String,
    spend: Double,
    metaLeads: Double,
    cpl: Double?,
    cpql: Double?,
    crm: Int,
    ql: Int,
    junk: Int,
    qlRatePct: Double?,
    junkRatePct: Double?,
    sym: String
) {
    val sem = QlarityThemeExtras.semantic
    QlarityCard(modifier = Modifier.fillMaxWidth().testTag("overview_totals_card")) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(modifier = Modifier.width(8.dp))
                QualRatePill(qlRatePct)
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompactMetric("Spend", QlarityFormat.currencyCompact(spend, sym), Modifier.weight(1f))
                CompactMetric("Meta leads", QlarityFormat.int(metaLeads), Modifier.weight(1f))
                CompactMetric("CPL", QlarityFormat.currencyExact(cpl, sym), Modifier.weight(1f))
                CompactMetric("CPQL", QlarityFormat.currencyExact(cpql, sym), Modifier.weight(1f))
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompactMetric("$crmName leads", QlarityFormat.int(crm), Modifier.weight(1f))
                CompactMetric("Qualified", "${QlarityFormat.int(ql)} (${QlarityFormat.pct(qlRatePct)})", Modifier.weight(1f))
                CompactMetric("Junk", "${QlarityFormat.int(junk)} (${QlarityFormat.pct(junkRatePct)})", Modifier.weight(1f))
            }
            BrandQualificationBar(ql = ql, junk = junk, crm = crm)
        }
    }
}

private data class BrandQualBarItem(
    val name: String,
    val qlRatePct: Double?,
    val ql: Int,
    val crm: Int,
    val spend: Double
)

@Composable
private fun BrandQualificationChartCard(
    brands: List<BrandQualBarItem>,
    sym: String
) {
    val sem = QlarityThemeExtras.semantic
    val maxPct = (brands.maxOfOrNull { it.qlRatePct ?: 0.0 } ?: 100.0).coerceAtLeast(1.0)
    QlarityCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Qualification rate by brand",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "Qualified share of CRM leads",
                        style = MaterialTheme.typography.bodySmall,
                        color = sem.muted
                    )
                }
                LegendDot(sem.good, "QL %")
            }
            brands.forEach { item ->
                val pct = item.qlRatePct ?: 0.0
                val barColor = when {
                    item.qlRatePct == null -> sem.muted
                    pct >= 25.0 -> sem.good
                    pct >= 12.0 -> sem.warn
                    else -> sem.bad
                }
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    HorizontalBarRow(
                        label = item.name,
                        valueText = QlarityFormat.pct(item.qlRatePct),
                        fraction = (pct / maxPct).toFloat().coerceIn(0f, 1f),
                        barColor = barColor
                    )
                    Text(
                        text = "${QlarityFormat.int(item.ql)} QL / ${QlarityFormat.int(item.crm)} CRM · Spend ${QlarityFormat.currencyCompact(item.spend, sym)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = sem.muted
                    )
                }
            }
        }
    }
}

@Composable
private fun LiveBrandPerfCard(
    b: LiveStats,
    crmName: String,
    salesConfigured: Boolean,
    sym: String
) {
    val roasVal = if (b.estRevenue != null && b.spend > 0) b.estRevenue / b.spend else null
    LocalBrandPerfCard(
        brandName = b.brand.ifBlank { "Unmapped" },
        crmName = crmName,
        spend = b.spend,
        metaLeads = b.metaLeads,
        cpl = b.cpl,
        cpql = b.cpql,
        crm = b.crm,
        ql = b.ql,
        junk = b.junk,
        sales = b.won,
        estRevenue = b.estRevenue,
        roas = roasVal,
        salesConfigured = salesConfigured,
        sym = sym
    )
}

@Composable
private fun LocalBrandPerfCard(
    brandName: String,
    crmName: String,
    spend: Double,
    metaLeads: Double,
    cpl: Double?,
    cpql: Double?,
    crm: Int,
    ql: Int,
    junk: Int,
    sales: Int?,
    estRevenue: Double?,
    roas: Double?,
    salesConfigured: Boolean,
    sym: String
) {
    val sem = QlarityThemeExtras.semantic
    val qlRatePct = if (crm > 0) (ql.toDouble() / crm) * 100.0 else null
    val qToJ = if (junk > 0) String.format(Locale.US, "%.2f : 1", ql.toDouble() / junk) else "N/A"
    val costPerSale = if (sales != null && sales > 0) spend / sales else null

    QlarityCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("overview_brand_card_${brandName.lowercase(Locale.ROOT).replace(" ", "_")}")
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = brandName,
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(modifier = Modifier.width(8.dp))
                QualRatePill(qlRatePct)
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompactMetric("Spend", QlarityFormat.currencyCompact(spend, sym), Modifier.weight(1f))
                CompactMetric("Meta leads", QlarityFormat.int(metaLeads), Modifier.weight(1f))
                CompactMetric("CPL", QlarityFormat.currencyExact(cpl, sym), Modifier.weight(1f))
                CompactMetric("CPQL", QlarityFormat.currencyExact(cpql, sym), Modifier.weight(1f))
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompactMetric("$crmName leads", QlarityFormat.int(crm), Modifier.weight(1f))
                CompactMetric("Qualified", QlarityFormat.int(ql), Modifier.weight(1f))
                CompactMetric("Junk", QlarityFormat.int(junk), Modifier.weight(1f))
                CompactMetric("Q : J", qToJ, Modifier.weight(1f))
            }

            if (salesConfigured) {
                HorizontalDivider(color = sem.border)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CompactMetric("Sales", QlarityFormat.int(sales), Modifier.weight(1f))
                    CompactMetric("Cost / sale", QlarityFormat.currencyExact(costPerSale, sym), Modifier.weight(1f))
                    CompactMetric("Est. rev", QlarityFormat.currencyCompact(estRevenue, sym), Modifier.weight(1f))
                    CompactMetric("ROAS", QlarityFormat.roas(roas), Modifier.weight(1f))
                }
            }

            BrandQualificationBar(ql = ql, junk = junk, crm = crm)
        }
    }
}

@Composable
private fun CompactMetric(label: String, value: String, modifier: Modifier = Modifier) {
    val sem = QlarityThemeExtras.semantic
    Column(modifier = modifier) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = sem.muted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun QualRatePill(qlRatePct: Double?) {
    val sem = QlarityThemeExtras.semantic
    val (fg, bg) = when {
        qlRatePct == null -> sem.muted to MaterialTheme.colorScheme.surfaceVariant
        qlRatePct >= 25.0 -> sem.good to sem.good.copy(alpha = 0.14f)
        qlRatePct >= 12.0 -> sem.amberText to sem.amberSoft
        else -> sem.bad to sem.badSoft
    }
    StatusPill(
        text = if (qlRatePct == null) "QL N/A" else "${QlarityFormat.pct(qlRatePct)} QL",
        textColor = fg,
        backgroundColor = bg
    )
}

@Composable
private fun BrandQualificationBar(ql: Int, junk: Int, crm: Int) {
    val sem = QlarityThemeExtras.semantic
    if (crm <= 0) {
        Text(
            text = "No CRM leads recorded in this period",
            style = MaterialTheme.typography.labelSmall,
            color = sem.muted
        )
        return
    }
    val other = (crm - ql - junk).coerceAtLeast(0)
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(10.dp)
                .clip(RoundedCornerShape(999.dp))
        ) {
            if (ql > 0) Box(Modifier.weight(ql.toFloat()).fillMaxSize().background(sem.good))
            if (junk > 0) Box(Modifier.weight(junk.toFloat()).fillMaxSize().background(sem.bad))
            if (other > 0) Box(Modifier.weight(other.toFloat()).fillMaxSize().background(MaterialTheme.colorScheme.surfaceVariant))
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "${QlarityFormat.pct((ql.toDouble() / crm) * 100.0)} qualified (${QlarityFormat.int(ql)})",
                style = MaterialTheme.typography.labelSmall,
                color = sem.good
            )
            Text(
                text = "${QlarityFormat.pct((junk.toDouble() / crm) * 100.0)} junk (${QlarityFormat.int(junk)})",
                style = MaterialTheme.typography.labelSmall,
                color = sem.bad
            )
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
                        .testTag("hero_sources_btn")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Icon(Icons.Filled.PieChart, contentDescription = null, tint = Amber, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(secondaryLabel, style = MaterialTheme.typography.labelLarge, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}
