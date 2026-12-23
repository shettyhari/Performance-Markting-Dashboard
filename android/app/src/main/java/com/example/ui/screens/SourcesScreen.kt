package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.PieChart
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.remote.LiveDashboard
import com.example.data.remote.LiveSourceStat
import com.example.domain.AnalyticsSnapshot
import com.example.domain.QlarityFormat
import com.example.ui.LiveRange
import com.example.ui.LiveUiState
import com.example.ui.QlarityUiState
import com.example.ui.components.BrandDropdown
import com.example.ui.components.IconBadge
import com.example.ui.components.LegendDot
import com.example.ui.components.LiveFilterControls
import com.example.ui.components.QlarityCard
import com.example.ui.components.SectionHeader
import com.example.ui.components.StatusPill
import com.example.ui.theme.AmberDark
import com.example.ui.theme.MetaBlue
import com.example.ui.theme.QlarityThemeExtras

private data class SourceRowUi(
    val key: String,
    val label: String,
    val dataSource: String,
    val leads: Double,
    val crm: Int,
    val ql: Int,
    val junk: Int,
    val won: Int?,
    val sharePct: Double?,   // 0..100
    val qlRatePct: Double?,  // 0..100
    val junkRatePct: Double?, // 0..100
    val rawSources: List<String>
)

private val WhatsAppGreen = Color(0xFF16A34A)

@Composable
fun SourcesScreen(
    uiState: QlarityUiState,
    snapshot: AnalyticsSnapshot,
    liveState: LiveUiState,
    liveDashboard: LiveDashboard?,
    onSelectBrand: (String?) -> Unit,
    onSelectLiveRange: (LiveRange) -> Unit,
    onSelectLiveCustomRange: (String, String) -> Unit,
    onSelectLiveBrand: (String?) -> Unit,
    onGoLive: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    val hasLocalData = uiState.leads.isNotEmpty() || uiState.adRows.isNotEmpty()

    val liveSourceRows = remember(liveDashboard?.sources) {
        liveDashboard?.sources?.map(::fromLive).orEmpty()
    }
    val localSourceRows = remember(snapshot.sourceBreakdown) {
        snapshot.sourceBreakdown.map { s ->
            SourceRowUi(
                key = s.key,
                label = s.label,
                dataSource = s.dataSource,
                leads = s.leads,
                crm = s.crm,
                ql = s.ql,
                junk = s.junk,
                won = s.won,
                sharePct = s.sharePct,
                qlRatePct = s.qlRatePct,
                junkRatePct = s.junkRatePct,
                rawSources = s.rawSources
            )
        }
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("sources_screen"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Column {
                Text(
                    text = "Source-wise performance",
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Text(
                    text = "Lead form, Landing page & WhatsApp contribution",
                    style = MaterialTheme.typography.bodySmall,
                    color = sem.muted
                )
            }
        }

        if (liveDashboard != null) {
            val brandOptions = if (liveDashboard.listedBrands.isNotEmpty()) {
                liveDashboard.listedBrands
            } else {
                liveDashboard.brands.map { it.brand }.filter { it.isNotBlank() }
            }
            val rows = liveSourceRows
            val activeLabel = liveDashboard.brand.ifBlank { "All listed brands" }
            val totalLeads = rows.sumOf { it.leads }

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

            if (rows.isEmpty()) {
                item {
                    QlarityCard(modifier = Modifier.fillMaxWidth()) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = "Source breakdown not yet available from server",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = "Redeploy the updated web backend to enable live Lead form, Landing page, and WhatsApp contribution percentages.",
                                style = MaterialTheme.typography.bodySmall,
                                color = sem.muted
                            )
                        }
                    }
                }
            } else {
                item {
                    SourceContributionOverviewCard(
                        title = "Source mix · $activeLabel",
                        subtitle = "${liveDashboard.from} – ${liveDashboard.to}",
                        totalLeads = totalLeads,
                        crmName = liveDashboard.crmName,
                        rows = rows
                    )
                }

                item {
                    SectionHeader(
                        title = "Contribution & qualification by source",
                        subtitle = "Lead form & LP from ${liveDashboard.crmName} · WhatsApp from Meta Ads"
                    )
                }

                items(rows, key = { "live_src_${it.key}" }) { row ->
                    SourceDetailCard(
                        row = row,
                        crmName = liveDashboard.crmName,
                        salesConfigured = liveDashboard.salesConfigured
                    )
                }

                if (liveState.brand.isNullOrBlank() && liveDashboard.sourcesByBrand.size >= 2) {
                    item {
                        SectionHeader(
                            title = "Source mix by brand",
                            subtitle = "Tap a brand to filter its breakdown"
                        )
                    }
                    item {
                        BrandSourceMixComparisonCard(
                            items = liveDashboard.sourcesByBrand.map { bs ->
                                bs.brand to bs.sources.map(::fromLive)
                            },
                            onPickBrand = onSelectLiveBrand
                        )
                    }
                }

                item {
                    Text(
                        text = "Lead form and Landing page come from CRM leads (repeats excluded). WhatsApp contribution is taken from Meta Ads conversations/leads.",
                        style = MaterialTheme.typography.labelSmall,
                        color = sem.muted
                    )
                }
            }
        } else if (!hasLocalData) {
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
                            imageVector = Icons.Filled.PieChart,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(40.dp)
                        )
                        Text(
                            text = "No lead source data yet",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Sign in on the Live tab to view Lead form, Landing page, and WhatsApp contribution percentages for each brand.",
                            style = MaterialTheme.typography.bodySmall,
                            color = sem.muted
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Button(
                            onClick = onGoLive,
                            modifier = Modifier.testTag("sources_go_live_btn")
                        ) {
                            Text(stringResource(R.string.empty_go_live))
                        }
                    }
                }
            }
        } else {
            val rows = localSourceRows
            val activeLabel = uiState.selectedBrand ?: "All listed brands"
            val totalLeads = rows.sumOf { it.leads }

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
                SourceContributionOverviewCard(
                    title = "Source mix · $activeLabel",
                    subtitle = "Local entries · ${snapshot.activeMonth}",
                    totalLeads = totalLeads,
                    crmName = snapshot.workspace.crmName,
                    rows = rows
                )
            }

            item {
                SectionHeader(
                    title = "Contribution & qualification by source",
                    subtitle = "Lead form & LP from ${snapshot.workspace.crmName} · WhatsApp from Meta Ads"
                )
            }

            items(rows, key = { "local_src_${it.key}" }) { row ->
                SourceDetailCard(
                    row = row,
                    crmName = snapshot.workspace.crmName,
                    salesConfigured = snapshot.salesConfigured
                )
            }
        }
    }
}

private fun fromLive(s: LiveSourceStat) = SourceRowUi(
    key = s.key,
    label = s.label,
    dataSource = s.dataSource,
    leads = s.leads,
    crm = s.crm,
    ql = s.ql,
    junk = s.junk,
    won = s.won,
    sharePct = s.sharePct?.times(100.0),
    qlRatePct = s.qlRate?.times(100.0),
    junkRatePct = s.junkRate?.times(100.0),
    rawSources = s.rawSources
)

@Composable
private fun sourceColor(key: String): Color {
    val sem = QlarityThemeExtras.semantic
    return when (key) {
        "leadform" -> MetaBlue
        "landing" -> AmberDark
        "whatsapp" -> WhatsAppGreen
        else -> sem.muted
    }
}

private fun sourceIcon(key: String): ImageVector = when (key) {
    "leadform" -> Icons.Filled.Description
    "landing" -> Icons.Filled.Language
    "whatsapp" -> Icons.Filled.Chat
    else -> Icons.Filled.MoreHoriz
}

@Composable
private fun SourceContributionOverviewCard(
    title: String,
    subtitle: String,
    totalLeads: Double,
    crmName: String,
    rows: List<SourceRowUi>
) {
    val sem = QlarityThemeExtras.semantic
    QlarityCard(modifier = Modifier.fillMaxWidth().testTag("sources_overview_card")) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = sem.muted
                    )
                }
                StatusPill(
                    text = "${QlarityFormat.int(totalLeads)} total",
                    textColor = MaterialTheme.colorScheme.primary,
                    backgroundColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
                )
            }

            if (totalLeads <= 0.0) {
                Text(
                    text = "No leads recorded in this period.",
                    style = MaterialTheme.typography.bodySmall,
                    color = sem.muted
                )
            } else {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(14.dp)
                        .clip(RoundedCornerShape(999.dp))
                ) {
                    rows.filter { it.leads > 0.0 }.forEach { r ->
                        Box(
                            modifier = Modifier
                                .weight(r.leads.toFloat())
                                .fillMaxSize()
                                .background(sourceColor(r.key))
                        )
                    }
                }
            }

            // Key contribution percentage tiles
            rows.chunked(2).forEach { pair ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    pair.forEach { r ->
                        val color = sourceColor(r.key)
                        val countNote = if (r.dataSource == "meta") {
                            "${QlarityFormat.int(r.leads)} Meta Ads" + if (r.crm > 0) " · ${QlarityFormat.int(r.crm)} $crmName" else ""
                        } else {
                            "${QlarityFormat.int(r.leads)} $crmName · ${QlarityFormat.int(r.ql)} QL"
                        }
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .background(color.copy(alpha = 0.09f))
                                .padding(horizontal = 12.dp, vertical = 10.dp)
                                .testTag("source_share_${r.key}")
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                LegendDot(color = color, label = r.label)
                                Text(
                                    text = QlarityFormat.pct(r.sharePct),
                                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = countNote,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = sem.muted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                    if (pair.size == 1) Spacer(modifier = Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun SourceDetailCard(
    row: SourceRowUi,
    crmName: String,
    salesConfigured: Boolean
) {
    val sem = QlarityThemeExtras.semantic
    val color = sourceColor(row.key)
    val isMeta = row.dataSource == "meta"

    QlarityCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("source_card_${row.key}")
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    IconBadge(
                        icon = sourceIcon(row.key),
                        tint = color,
                        backgroundColor = color.copy(alpha = 0.14f)
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Column {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = row.label,
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            if (isMeta) {
                                StatusPill(
                                    text = "Meta Ads",
                                    textColor = color,
                                    backgroundColor = color.copy(alpha = 0.12f)
                                )
                            }
                        }
                        Text(
                            text = if (isMeta) {
                                "${QlarityFormat.int(row.leads)} conversations/leads from Meta Ads"
                            } else {
                                "${QlarityFormat.int(row.crm)} $crmName leads"
                            },
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.muted
                        )
                    }
                }
                StatusPill(
                    text = if (row.sharePct != null) "${QlarityFormat.pct(row.sharePct)} share" else "N/A",
                    textColor = color,
                    backgroundColor = color.copy(alpha = 0.14f)
                )
            }

            if (row.crm > 0) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (isMeta) {
                        SourceMetric("$crmName", QlarityFormat.int(row.crm), Modifier.weight(1f))
                    }
                    SourceMetric("Qualified", QlarityFormat.int(row.ql), Modifier.weight(1f))
                    SourceMetric("QL rate", QlarityFormat.pct(row.qlRatePct), Modifier.weight(1f))
                    SourceMetric("Junk rate", QlarityFormat.pct(row.junkRatePct), Modifier.weight(1f))
                    if (salesConfigured && !isMeta) {
                        SourceMetric("Sales", QlarityFormat.int(row.won), Modifier.weight(1f))
                    }
                }

                val other = (row.crm - row.ql - row.junk).coerceAtLeast(0)
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(8.dp)
                            .clip(RoundedCornerShape(999.dp))
                    ) {
                        if (row.ql > 0) Box(Modifier.weight(row.ql.toFloat()).fillMaxSize().background(sem.good))
                        if (row.junk > 0) Box(Modifier.weight(row.junk.toFloat()).fillMaxSize().background(sem.bad))
                        if (other > 0) Box(Modifier.weight(other.toFloat()).fillMaxSize().background(MaterialTheme.colorScheme.surfaceVariant))
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = "${QlarityFormat.int(row.ql)} qualified",
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.good
                        )
                        Text(
                            text = "${QlarityFormat.int(row.junk)} junk",
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.bad
                        )
                    }
                }
            } else if (isMeta) {
                Text(
                    text = "Contribution is from Meta Ads data. Qualification (QL / junk) is N/A until WhatsApp leads are tracked in $crmName.",
                    style = MaterialTheme.typography.labelSmall,
                    color = sem.muted
                )
            } else {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SourceMetric("Qualified", QlarityFormat.int(0), Modifier.weight(1f))
                    SourceMetric("QL rate", "N/A", Modifier.weight(1f))
                    SourceMetric("Junk rate", "N/A", Modifier.weight(1f))
                }
            }

            if (row.rawSources.isNotEmpty()) {
                HorizontalDivider(color = sem.border)
                Text(
                    text = "CRM sources: ${row.rawSources.joinToString(", ")}",
                    style = MaterialTheme.typography.labelSmall,
                    color = sem.muted,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun SourceMetric(label: String, value: String, modifier: Modifier = Modifier) {
    val sem = QlarityThemeExtras.semantic
    Column(modifier = modifier) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = sem.muted,
            maxLines = 1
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
private fun BrandSourceMixComparisonCard(
    items: List<Pair<String, List<SourceRowUi>>>,
    onPickBrand: (String) -> Unit
) {
    val sem = QlarityThemeExtras.semantic
    QlarityCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                LegendDot(MetaBlue, "Lead form")
                LegendDot(AmberDark, "Landing page")
                LegendDot(WhatsAppGreen, "WhatsApp")
            }
            items.forEachIndexed { idx, (brand, srcRows) ->
                if (idx > 0) HorizontalDivider(color = sem.border)
                val total = srcRows.sumOf { it.leads }
                val lf = srcRows.firstOrNull { it.key == "leadform" }?.sharePct
                val lp = srcRows.firstOrNull { it.key == "landing" }?.sharePct
                val wa = srcRows.firstOrNull { it.key == "whatsapp" }?.sharePct
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onPickBrand(brand) }
                        .padding(vertical = 4.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = brand,
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            text = "${QlarityFormat.int(total)} total",
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.muted
                        )
                    }
                    if (total > 0.0) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(10.dp)
                                .clip(RoundedCornerShape(999.dp))
                        ) {
                            srcRows.filter { it.leads > 0.0 }.forEach { r ->
                                Box(
                                    modifier = Modifier
                                        .weight(r.leads.toFloat())
                                        .fillMaxSize()
                                        .background(sourceColor(r.key))
                                )
                            }
                        }
                    }
                    Text(
                        text = "Lead form ${QlarityFormat.pct(lf)} · Landing page ${QlarityFormat.pct(lp)} · WhatsApp ${QlarityFormat.pct(wa)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = sem.muted
                    )
                }
            }
        }
    }
}
