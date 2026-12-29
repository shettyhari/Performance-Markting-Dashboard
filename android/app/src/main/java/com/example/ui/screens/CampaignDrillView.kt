package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import com.example.data.remote.LiveAdBreakdownRow
import com.example.data.remote.LiveDrillResult
import com.example.domain.QlarityFormat
import com.example.ui.components.QlarityCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.Amber
import com.example.ui.theme.Navy
import com.example.ui.theme.NavyLight
import com.example.ui.theme.QlarityThemeExtras
import java.util.Locale

private enum class DrillSort(val label: String) {
    SPEND("Spend"),
    QL("QL"),
    CPL("CPL"),
    QL_RATE("QL %")
}

@Composable
internal fun LiveCampaignDrillView(
    campaignName: String,
    adsetName: String?,
    dateRangeLabel: String,
    crmName: String,
    currencySymbol: String,
    result: LiveDrillResult?,
    busy: Boolean,
    error: String?,
    onSelectAdset: (String) -> Unit,
    onBack: () -> Unit,
    onBackToCampaigns: () -> Unit,
    onBackToAdsets: () -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    BackHandler { onBack() }

    val sem = QlarityThemeExtras.semantic
    val isAdLevel = adsetName != null
    var query by remember(campaignName, adsetName) { mutableStateOf("") }
    var sortBy by remember(campaignName, adsetName) { mutableStateOf(DrillSort.SPEND) }

    val sortedRows = remember(result?.rows, query, sortBy, isAdLevel) {
        val raw = result?.rows.orEmpty()
        val filtered = raw.filter { row ->
            val title = if (isAdLevel) row.ad else row.adset
            query.isBlank() || title.contains(query, ignoreCase = true)
        }
        when (sortBy) {
            DrillSort.SPEND -> filtered.sortedWith(compareByDescending<LiveAdBreakdownRow> { it.spend }.thenByDescending { it.crm })
            DrillSort.QL -> filtered.sortedWith(compareByDescending<LiveAdBreakdownRow> { it.ql }.thenByDescending { it.spend })
            DrillSort.CPL -> filtered.sortedBy { it.cpl ?: Double.MAX_VALUE }
            DrillSort.QL_RATE -> filtered.sortedByDescending { it.qlRate ?: -1.0 }
        }
    }

    val total = result?.total

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag(if (isAdLevel) "campaign_drill_ads_view" else "campaign_drill_adsets_view"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            DrillHeaderBanner(
                campaignName = campaignName,
                adsetName = adsetName,
                dateRangeLabel = dateRangeLabel,
                busy = busy,
                onBack = onBack,
                onBackToCampaigns = onBackToCampaigns,
                onBackToAdsets = onBackToAdsets,
                onRefresh = onRetry
            )
        }

        if (busy) {
            item {
                LinearProgressIndicator(
                    color = Amber,
                    trackColor = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        if (!error.isNullOrBlank()) {
            item {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = sem.badSoft,
                    border = BorderStroke(1.dp, sem.bad.copy(alpha = 0.35f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.WarningAmber,
                            contentDescription = null,
                            tint = sem.bad,
                            modifier = Modifier.size(20.dp)
                        )
                        Text(
                            text = error,
                            style = MaterialTheme.typography.bodySmall,
                            color = sem.bad,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(
                            onClick = onRetry,
                            modifier = Modifier.testTag("drill_retry_btn")
                        ) {
                            Text("Retry", color = sem.bad, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        if (total != null) {
            item {
                DrillSummaryCard(
                    title = if (isAdLevel) adsetName.orEmpty() else campaignName,
                    subtitle = if (isAdLevel) "Ad set total · ${sortedRows.size} ${if (sortedRows.size == 1) "ad" else "ads"}"
                    else "Campaign total · ${sortedRows.size} ${if (sortedRows.size == 1) "ad set" else "ad sets"}",
                    row = total,
                    crmName = crmName,
                    salesConfigured = result.salesConfigured,
                    sym = currencySymbol
                )
            }
        }

        item {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = {
                    Text(
                        stringResource(
                            if (isAdLevel) R.string.campaigns_search_ads_hint
                            else R.string.campaigns_search_adsets_hint
                        )
                    )
                },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                trailingIcon = if (query.isNotEmpty()) {
                    {
                        IconButton(onClick = { query = "" }) {
                            Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close))
                        }
                    }
                } else null,
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("drill_search_input")
            )
        }

        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(DrillSort.entries) { sortOption ->
                    val selected = sortBy == sortOption
                    FilterChip(
                        selected = selected,
                        onClick = { sortBy = sortOption },
                        label = { Text("Sort: ${sortOption.label}", maxLines = 1) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MaterialTheme.colorScheme.primary,
                            selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                        ),
                        modifier = Modifier.testTag("drill_sort_${sortOption.name.lowercase(Locale.ROOT)}")
                    )
                }
            }
        }

        when {
            result == null && busy -> {
                item {
                    QlarityCard(modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 22.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            CircularProgressIndicator(
                                color = MaterialTheme.colorScheme.primary,
                                strokeWidth = 2.5.dp,
                                modifier = Modifier.size(22.dp)
                            )
                            Spacer(modifier = Modifier.width(12.dp))
                            Text(
                                text = if (isAdLevel) "Loading ads & qualification…" else "Loading ad sets & qualification…",
                                style = MaterialTheme.typography.bodyMedium,
                                color = sem.muted
                            )
                        }
                    }
                }
            }
            sortedRows.isEmpty() -> {
                item {
                    QlarityCard(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 18.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Layers,
                                contentDescription = null,
                                tint = sem.muted,
                                modifier = Modifier.size(32.dp)
                            )
                            Text(
                                text = if (query.isNotBlank()) "No matches for \"$query\""
                                else if (isAdLevel) "No ads found in this ad set"
                                else "No ad sets found for this campaign",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = "Try adjusting the date range or search filter.",
                                style = MaterialTheme.typography.bodySmall,
                                color = sem.muted
                            )
                        }
                    }
                }
            }
            else -> {
                items(
                    items = sortedRows,
                    key = { row ->
                        if (isAdLevel) "${row.adset}|${row.ad}" else row.adset
                    }
                ) { row ->
                    DrillItemCard(
                        row = row,
                        isAdLevel = isAdLevel,
                        crmName = crmName,
                        salesConfigured = result?.salesConfigured == true,
                        sym = currencySymbol,
                        onClick = if (!isAdLevel) {
                            { onSelectAdset(row.adset) }
                        } else null
                    )
                }
            }
        }
    }
}

@Composable
private fun DrillHeaderBanner(
    campaignName: String,
    adsetName: String?,
    dateRangeLabel: String,
    busy: Boolean,
    onBack: () -> Unit,
    onBackToCampaigns: () -> Unit,
    onBackToAdsets: () -> Unit,
    onRefresh: () -> Unit
) {
    val isAdLevel = adsetName != null
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(Brush.linearGradient(colors = listOf(Navy, NavyLight)))
            .padding(horizontal = 10.dp, vertical = 12.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(
                    onClick = onBack,
                    modifier = Modifier.testTag("drill_back_btn")
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                        contentDescription = stringResource(R.string.cd_back),
                        tint = Color.White
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = Amber
                        ) {
                            Text(
                                text = if (isAdLevel) "ADS" else "AD SETS",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                color = Navy,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                        Text(
                            text = dateRangeLabel,
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White.copy(alpha = 0.8f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Spacer(modifier = Modifier.height(3.dp))
                    Text(
                        text = if (isAdLevel) adsetName.orEmpty() else campaignName,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = Color.White,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                IconButton(
                    onClick = onRefresh,
                    enabled = !busy,
                    modifier = Modifier.testTag("drill_refresh_btn")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Refresh,
                        contentDescription = "Refresh breakdown",
                        tint = Color.White
                    )
                }
            }

            LazyRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                item {
                    BreadcrumbChip(
                        label = "Campaigns",
                        active = false,
                        onClick = onBackToCampaigns,
                        tag = "drill_crumb_campaigns"
                    )
                }
                item {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                        contentDescription = null,
                        tint = Color.White.copy(alpha = 0.6f),
                        modifier = Modifier.size(16.dp)
                    )
                }
                item {
                    BreadcrumbChip(
                        label = campaignName,
                        active = !isAdLevel,
                        onClick = if (isAdLevel) onBackToAdsets else null,
                        tag = "drill_crumb_campaign"
                    )
                }
                if (isAdLevel) {
                    item {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                            contentDescription = null,
                            tint = Color.White.copy(alpha = 0.6f),
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    item {
                        BreadcrumbChip(
                            label = adsetName.orEmpty(),
                            active = true,
                            onClick = null,
                            tag = "drill_crumb_adset"
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun BreadcrumbChip(
    label: String,
    active: Boolean,
    onClick: (() -> Unit)?,
    tag: String
) {
    Surface(
        onClick = onClick ?: {},
        enabled = onClick != null,
        shape = RoundedCornerShape(999.dp),
        color = if (active) Color.White.copy(alpha = 0.22f) else Color.White.copy(alpha = 0.1f),
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .testTag(tag)
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall.copy(
                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium
            ),
            color = if (active) Color.White else Color.White.copy(alpha = 0.85f),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
        )
    }
}

@Composable
private fun DrillSummaryCard(
    title: String,
    subtitle: String,
    row: LiveAdBreakdownRow,
    crmName: String,
    salesConfigured: Boolean,
    sym: String
) {
    val sem = QlarityThemeExtras.semantic
    val qlPct = row.qlRate?.times(100.0)
    val (qlFg, qlBg) = qlRateColors(qlPct, sem)
    QlarityCard(modifier = Modifier.fillMaxWidth().testTag("drill_summary_card")) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.labelSmall,
                        color = sem.muted
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                StatusPill(
                    text = "QL ${QlarityFormat.pct(qlPct)}",
                    textColor = qlFg,
                    backgroundColor = qlBg
                )
            }
            HorizontalDivider(color = sem.border)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                MetricCol("Spend", QlarityFormat.currencyCompact(row.spend, sym))
                MetricCol("Meta", QlarityFormat.int(row.metaLeads))
                MetricCol(crmName, QlarityFormat.int(row.crm))
                MetricCol("QL", QlarityFormat.int(row.ql))
                MetricCol("Junk", QlarityFormat.int(row.junk))
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                MetricCol("CPL", QlarityFormat.currencyExact(row.cpl, sym))
                MetricCol("CPQL", QlarityFormat.currencyExact(row.cpql, sym))
                MetricCol("Junk %", QlarityFormat.pct(row.junkRate?.times(100.0)))
                MetricCol("CTR", QlarityFormat.pct(row.ctr?.times(100.0)))
                if (salesConfigured) {
                    MetricCol("Won", QlarityFormat.int(row.won))
                } else {
                    MetricCol("Clicks", QlarityFormat.int(row.clicks))
                }
            }
        }
    }
}

@Composable
private fun DrillItemCard(
    row: LiveAdBreakdownRow,
    isAdLevel: Boolean,
    crmName: String,
    salesConfigured: Boolean,
    sym: String,
    onClick: (() -> Unit)?
) {
    val sem = QlarityThemeExtras.semantic
    val title = if (isAdLevel) row.ad.ifBlank { "(Not set)" } else row.adset.ifBlank { "(Not set)" }
    val qlPct = row.qlRate?.times(100.0)
    val (qlFg, qlBg) = qlRateColors(qlPct, sem)
    val safeTag = title.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]+"), "_")

    QlarityCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag(if (isAdLevel) "drill_ad_card_$safeTag" else "drill_adset_card_$safeTag"),
        onClick = onClick
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (!isAdLevel && row.adCount > 0) {
                        Text(
                            text = "${row.adCount} ${if (row.adCount == 1) "ad" else "ads"}",
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.muted
                        )
                    }
                }
                Spacer(modifier = Modifier.width(8.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    StatusPill(
                        text = "QL ${QlarityFormat.pct(qlPct)}",
                        textColor = qlFg,
                        backgroundColor = qlBg
                    )
                    if (!isAdLevel) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                            contentDescription = stringResource(R.string.campaigns_tap_for_ads),
                            tint = sem.muted,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }
            }

            HorizontalDivider(color = sem.border)

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                MetricCol("Spend", QlarityFormat.currencyCompact(row.spend, sym))
                MetricCol("Meta", QlarityFormat.int(row.metaLeads))
                MetricCol(crmName, QlarityFormat.int(row.crm))
                MetricCol("QL", QlarityFormat.int(row.ql))
                MetricCol("Junk", QlarityFormat.int(row.junk))
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = buildString {
                        append("CPL ${QlarityFormat.currencyExact(row.cpl, sym)}")
                        append(" · CPQL ${QlarityFormat.currencyExact(row.cpql, sym)}")
                        append(" · CTR ${QlarityFormat.pct(row.ctr?.times(100.0))}")
                        if (salesConfigured && row.won != null) {
                            append(" · Won ${QlarityFormat.int(row.won)}")
                        }
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = sem.muted,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
            }

            if (!isAdLevel) {
                Text(
                    text = stringResource(R.string.campaigns_tap_for_ads),
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }
    }
}

@Composable
private fun MetricCol(label: String, value: String) {
    val sem = QlarityThemeExtras.semantic
    Column {
        Text(label, style = MaterialTheme.typography.labelSmall, color = sem.muted)
        Text(
            value,
            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}

private fun qlRateColors(
    qlPct: Double?,
    sem: com.example.ui.theme.SemanticColors
): Pair<Color, Color> = when {
    qlPct == null || !qlPct.isFinite() -> sem.muted to sem.muted.copy(alpha = 0.14f)
    qlPct >= 30.0 -> sem.good to sem.goodSoft
    qlPct >= 15.0 -> sem.warn to sem.warnSoft
    else -> sem.bad to sem.badSoft
}
