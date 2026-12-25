package com.example.ui.screens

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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.PieChart
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.TrackChanges
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.example.R
import com.example.data.remote.LiveBrandTarget
import com.example.data.remote.LiveTargetReport
import com.example.data.remote.LiveTargetSide
import com.example.domain.QlarityFormat
import com.example.ui.LiveUiState
import com.example.ui.TargetsMode
import com.example.ui.components.BrandDropdown
import com.example.ui.components.HorizontalBarRow
import com.example.ui.components.LegendDot
import com.example.ui.components.QlarityCard
import com.example.ui.components.SectionHeader
import com.example.ui.components.StatusPill
import com.example.ui.components.formatShortDay
import com.example.ui.theme.Amber
import com.example.ui.theme.Navy
import com.example.ui.theme.NavyLight
import com.example.ui.theme.QlarityThemeExtras
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.TextStyle
import java.util.Date
import java.util.Locale
import kotlin.math.roundToLong

private const val AUTO_REFRESH_INTERVAL_MS = 60_000L

@Composable
fun TargetsScreen(
    liveState: LiveUiState,
    onSelectMode: (TargetsMode) -> Unit,
    onSelectCutoffDay: (String?) -> Unit,
    onSelectBrand: (String?) -> Unit,
    onRefresh: () -> Unit,
    onSilentRefresh: () -> Unit,
    onOpenAskQlarity: () -> Unit,
    onOpenSources: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    val lifecycleOwner = LocalLifecycleOwner.current
    var showDatePicker by remember { mutableStateOf(false) }

    val report = liveState.targetReport
    val sym = remember(liveState.workspace?.currency, liveState.data?.currency) {
        QlarityFormat.symbolFor(liveState.workspace?.currency ?: liveState.data?.currency ?: "INR")
    }
    val brandOptions = remember(report?.listedBrands, liveState.data?.listedBrands, liveState.data?.brands) {
        when {
            !report?.listedBrands.isNullOrEmpty() -> report!!.listedBrands
            !liveState.data?.listedBrands.isNullOrEmpty() -> liveState.data!!.listedBrands
            else -> liveState.data?.brands?.map { it.brand }?.filter { it.isNotBlank() }.orEmpty()
        }
    }
    val lastUpdatedLabel = remember(liveState.targetsLoadedAtMs) {
        liveState.targetsLoadedAtMs?.let { ts ->
            val fmt = SimpleDateFormat("h:mm a", Locale.US)
            "Updated ${fmt.format(Date(ts))}"
        }
    }
    val monthHeaderLabel = remember(report?.month, report?.daysElapsed, report?.daysInMonth) {
        if (report == null) null
        else {
            val monthText = formatMonthLabel(report.month)
            "$monthText · Day ${report.daysElapsed}/${report.daysInMonth}"
        }
    }
    val comparisonItems = remember(report?.brands, liveState.brand, liveState.targetsMode) {
        if (report == null || !liveState.brand.isNullOrBlank()) emptyList()
        else {
            val useFtd = liveState.targetsMode == TargetsMode.FTD
            report.brands
                .filter { (if (useFtd) it.ftd.leadAchPct else it.mtd.leadAchPct) != null }
                .sortedByDescending { (if (useFtd) it.ftd.leadAchPct else it.mtd.leadAchPct) ?: -1.0 }
        }
    }
    val missingOutsideText = remember(report?.outsideListedBrands) {
        val out = report?.outsideListedBrands ?: return@remember null
        if (out.mtdSpend <= 0.0 && out.ftdSpend <= 0.0 && out.mtdCrm <= 0 && out.ftdCrm <= 0) null
        else {
            val names = out.names.take(3).joinToString(", ")
            val extra = if (out.names.size > 3) " +${out.names.size - 3} more" else ""
            val label = if (names.isNotBlank()) " ($names$extra)" else ""
            "Outside listed brands$label: MTD ${QlarityFormat.currencyCompact(out.mtdSpend, sym)} · ${QlarityFormat.int(out.mtdCrm)} CRM · FTD ${QlarityFormat.currencyCompact(out.ftdSpend, sym)} · ${QlarityFormat.int(out.ftdCrm)} CRM (not included in totals)."
        }
    }

    LaunchedEffect(lifecycleOwner, liveState.workspace?.id, liveState.targetsCutoffDay, liveState.brand) {
        if (liveState.workspace == null) return@LaunchedEffect
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            if (liveState.targetReport == null && !liveState.targetsBusy) {
                onSilentRefresh()
            }
            while (true) {
                delay(AUTO_REFRESH_INTERVAL_MS)
                onSilentRefresh()
            }
        }
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("targets_screen"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            TargetsHeroBanner(
                workspaceName = liveState.workspace?.name ?: liveState.data?.workspaceName ?: "Targets",
                monthLabel = monthHeaderLabel,
                lastUpdated = lastUpdatedLabel,
                isBusy = liveState.targetsBusy,
                onRefresh = onRefresh,
                onOpenAskQlarity = onOpenAskQlarity,
                onOpenSources = onOpenSources
            )
        }

        item {
            TargetsControlsSection(
                cutoffDisplay = formatCutoffDisplay(liveState.targetsCutoffDay, report?.cutoff),
                brands = brandOptions,
                selectedBrand = liveState.brand,
                selectedMode = liveState.targetsMode,
                onOpenDatePicker = { showDatePicker = true },
                onSelectBrand = onSelectBrand,
                onSelectMode = onSelectMode
            )
        }

        if (liveState.targetsBusy) {
            item {
                LinearProgressIndicator(
                    color = Amber,
                    trackColor = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        if (!liveState.targetsError.isNullOrBlank()) {
            item {
                TargetsErrorBanner(
                    message = liveState.targetsError,
                    onRetry = onRefresh
                )
            }
        }

        if (report == null) {
            item {
                if (liveState.targetsBusy) {
                    QlarityCard(modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 20.dp),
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
                                text = "Loading real-time MTD & FTD targets…",
                                style = MaterialTheme.typography.bodyMedium,
                                color = sem.muted
                            )
                        }
                    }
                } else {
                    QlarityCard(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 16.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.TrackChanges,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(36.dp)
                            )
                            Text(
                                text = "No target report loaded yet",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = "Pull live MTD & FTD targets vs achieved leads, CPL, budget, and CRM sync for this workspace.",
                                style = MaterialTheme.typography.bodySmall,
                                color = sem.muted
                            )
                            Button(
                                onClick = onRefresh,
                                modifier = Modifier.testTag("targets_empty_load_btn")
                            ) {
                                Text("Load targets")
                            }
                        }
                    }
                }
            }
        } else {
            if (report.missingTargetBrands.isNotEmpty()) {
                item {
                    MissingTargetsBanner(missingBrands = report.missingTargetBrands)
                }
            }

            item {
                TargetSummaryCard(
                    target = report.total,
                    title = if (report.brand.isNotBlank()) report.brand else "All listed brands",
                    daysElapsed = report.daysElapsed,
                    daysInMonth = report.daysInMonth,
                    cutoffIso = report.cutoff,
                    mode = liveState.targetsMode,
                    sym = sym
                )
            }

            if (comparisonItems.size >= 2) {
                item {
                    BrandAchievementComparisonCard(
                        items = comparisonItems,
                        useFtd = liveState.targetsMode == TargetsMode.FTD
                    )
                }
            }

            item {
                SectionHeader(
                    title = "Brand-wise target vs achieved",
                    subtitle = when (liveState.targetsMode) {
                        TargetsMode.FTD -> "For ${formatShortDay(report.cutoff)} (daily split of monthly target)"
                        TargetsMode.MTD -> "Month-to-date: ${formatShortDay(report.monthStart)} – ${formatShortDay(report.cutoff)}"
                        TargetsMode.BOTH -> "Day ${report.daysElapsed} of ${report.daysInMonth} · FTD & MTD"
                    }
                )
            }

            if (report.brands.isEmpty()) {
                item {
                    QlarityCard(modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = "No listed brands found for this workspace and month.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = sem.muted
                        )
                    }
                }
            } else {
                items(
                    items = report.brands,
                    key = { it.brand.ifBlank { "unmapped" } }
                ) { brandRow ->
                    BrandTargetCard(
                        item = brandRow,
                        mode = liveState.targetsMode,
                        cutoffIso = report.cutoff,
                        daysElapsed = report.daysElapsed,
                        daysInMonth = report.daysInMonth,
                        sym = sym
                    )
                }
            }

            if (missingOutsideText != null) {
                item {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Info,
                                contentDescription = null,
                                tint = sem.muted,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = missingOutsideText,
                                style = MaterialTheme.typography.labelSmall,
                                color = sem.muted
                            )
                        }
                    }
                }
            }
        }
    }

    if (showDatePicker) {
        TargetsCutoffDateDialog(
            initialDayIso = liveState.targetsCutoffDay ?: report?.cutoff,
            onDismiss = { showDatePicker = false },
            onSelect = { dayIso ->
                showDatePicker = false
                onSelectCutoffDay(dayIso)
            }
        )
    }
}

@Composable
private fun TargetsHeroBanner(
    workspaceName: String,
    monthLabel: String?,
    lastUpdated: String?,
    isBusy: Boolean,
    onRefresh: () -> Unit,
    onOpenAskQlarity: () -> Unit,
    onOpenSources: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(colors = listOf(Navy, NavyLight)))
            .padding(18.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = Amber
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(6.dp)
                                    .clip(CircleShape)
                                    .background(Navy)
                            )
                            Text(
                                text = stringResource(R.string.targets_realtime_badge),
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                color = Navy,
                                maxLines = 1
                            )
                        }
                    }
                    if (!monthLabel.isNullOrBlank()) {
                        Text(
                            text = monthLabel,
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White.copy(alpha = 0.85f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                IconButton(
                    onClick = onRefresh,
                    enabled = !isBusy,
                    modifier = Modifier.testTag("targets_refresh_btn")
                ) {
                    if (isBusy) {
                        CircularProgressIndicator(
                            color = Amber,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(18.dp)
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Filled.Refresh,
                            contentDescription = stringResource(R.string.cd_refresh_targets),
                            tint = Color.White,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = "MTD & FTD Targets",
                    style = MaterialTheme.typography.headlineSmall,
                    color = Color.White
                )
                val subtitleText = buildString {
                    append(workspaceName)
                    if (!lastUpdated.isNullOrBlank()) {
                        append(" · ")
                        append(lastUpdated)
                    }
                    append(" · Auto-refresh 60s")
                }
                Text(
                    text = subtitleText,
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.White.copy(alpha = 0.78f),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = onOpenAskQlarity,
                    colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = Navy),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.testTag("targets_ask_qlarity_btn")
                ) {
                    Icon(
                        imageVector = Icons.Filled.AutoAwesome,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Ask Qlarity")
                }
                OutlinedButton(
                    onClick = onOpenSources,
                    border = BorderStroke(1.dp, Color.White.copy(alpha = 0.35f)),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.testTag("targets_sources_btn")
                ) {
                    Icon(
                        imageVector = Icons.Filled.PieChart,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Sources")
                }
            }
        }
    }
}

@Composable
private fun TargetsControlsSection(
    cutoffDisplay: String,
    brands: List<String>,
    selectedBrand: String?,
    selectedMode: TargetsMode,
    onOpenDatePicker: () -> Unit,
    onSelectBrand: (String?) -> Unit,
    onSelectMode: (TargetsMode) -> Unit
) {
    val sem = QlarityThemeExtras.semantic
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                onClick = onOpenDatePicker,
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, sem.border),
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 56.dp)
                    .testTag("targets_cutoff_btn")
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Outlined.CalendarMonth,
                        contentDescription = stringResource(R.string.cd_select_cutoff_date),
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = stringResource(R.string.filter_cutoff_date),
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.muted,
                            maxLines = 1
                        )
                        Text(
                            text = cutoffDisplay,
                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Icon(
                        imageVector = Icons.Filled.ArrowDropDown,
                        contentDescription = null,
                        tint = sem.muted,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }

            if (brands.isNotEmpty()) {
                BrandDropdown(
                    brands = brands,
                    selectedBrand = selectedBrand,
                    onSelect = onSelectBrand,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(TargetsMode.entries) { mode ->
                val selected = selectedMode == mode
                FilterChip(
                    selected = selected,
                    onClick = { onSelectMode(mode) },
                    label = {
                        Text(
                            text = when (mode) {
                                TargetsMode.BOTH -> "Both (FTD & MTD)"
                                TargetsMode.FTD -> "FTD only"
                                TargetsMode.MTD -> "MTD only"
                            },
                            maxLines = 1
                        )
                    },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.primary,
                        selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                    ),
                    border = FilterChipDefaults.filterChipBorder(
                        enabled = true,
                        selected = selected,
                        borderColor = sem.border
                    ),
                    modifier = Modifier.testTag("targets_mode_${mode.name.lowercase(Locale.ROOT)}")
                )
            }
        }
    }
}

@Composable
private fun TargetsErrorBanner(
    message: String,
    onRetry: () -> Unit
) {
    val sem = QlarityThemeExtras.semantic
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
                text = message,
                style = MaterialTheme.typography.bodySmall,
                color = sem.bad,
                modifier = Modifier.weight(1f)
            )
            TextButton(
                onClick = onRetry,
                modifier = Modifier.testTag("targets_retry_btn")
            ) {
                Text("Retry", color = sem.bad, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun MissingTargetsBanner(missingBrands: List<String>) {
    val sem = QlarityThemeExtras.semantic
    val listText = if (missingBrands.size <= 3) {
        missingBrands.joinToString(", ")
    } else {
        missingBrands.take(3).joinToString(", ") + " +${missingBrands.size - 3} more"
    }
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = sem.amberSoft,
        border = BorderStroke(1.dp, Amber.copy(alpha = 0.55f)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.Top
        ) {
            Icon(
                imageVector = Icons.Outlined.Info,
                contentDescription = null,
                tint = sem.amberText,
                modifier = Modifier.size(18.dp)
            )
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "Monthly targets not set for $listText",
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                    color = sem.amberText
                )
                Text(
                    text = "Add goals under Settings › Report targets on the Qlarity web app. Missing ratios show N/A.",
                    style = MaterialTheme.typography.bodySmall,
                    color = sem.amberText.copy(alpha = 0.9f)
                )
            }
        }
    }
}

@Composable
private fun TargetSummaryCard(
    target: LiveBrandTarget,
    title: String,
    daysElapsed: Int,
    daysInMonth: Int,
    cutoffIso: String,
    mode: TargetsMode,
    sym: String
) {
    val sem = QlarityThemeExtras.semantic
    val primaryPct = if (mode == TargetsMode.FTD) target.ftd.leadAchPct else target.mtd.leadAchPct
    val (statusLabel, statusFg, statusBg) = achievementBadge(primaryPct, target.hasTargets, sem)

    QlarityCard(modifier = Modifier.fillMaxWidth().testTag("targets_summary_card")) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    val goalMeta = buildMonthlyGoalSummary(target, sym)
                    Text(
                        text = goalMeta,
                        style = MaterialTheme.typography.labelSmall,
                        color = sem.muted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                StatusPill(text = statusLabel, textColor = statusFg, backgroundColor = statusBg)
            }

            if (mode != TargetsMode.MTD) {
                TargetPeriodBlock(
                    heading = "FTD · ${formatShortDay(cutoffIso)}",
                    side = target.ftd,
                    sym = sym
                )
            }

            if (mode == TargetsMode.BOTH) {
                HorizontalDivider(color = sem.border)
            }

            if (mode != TargetsMode.FTD) {
                TargetPeriodBlock(
                    heading = "MTD · Day $daysElapsed/$daysInMonth",
                    side = target.mtd,
                    sym = sym
                )
            }

            HorizontalDivider(color = sem.border)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                MiniMetric(
                    label = "Target CPL",
                    value = QlarityFormat.currencyExact(target.targetCpl, sym),
                    modifier = Modifier.weight(1f)
                )
                MiniMetric(
                    label = "Actual MTD CPL",
                    value = QlarityFormat.currencyExact(target.actualMtdCpl, sym),
                    modifier = Modifier.weight(1f)
                )
                val cplAchColor = cplAchievementColor(target.cplAchPct, sem)
                MiniMetric(
                    label = "CPL Ach",
                    value = formatRatioPct(target.cplAchPct),
                    valueColor = cplAchColor,
                    modifier = Modifier.weight(1f)
                )
            }

            if (mode != TargetsMode.FTD && target.projectedMonthLeads != null && target.monthlyLeadTarget != null) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Projected month-end leads",
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.muted
                        )
                        val paceColor = achievementColor(target.leadPacePct, sem)
                        Text(
                            text = "${formatLeadCount(target.projectedMonthLeads)} (${formatRatioPct(target.leadPacePct)})",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                            color = paceColor
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun TargetPeriodBlock(
    heading: String,
    side: LiveTargetSide,
    sym: String
) {
    val sem = QlarityThemeExtras.semantic
    val leadColor = achievementColor(side.leadAchPct, sem)
    val spendColor = spendPacingColor(side.spendPct, sem)
    val (syncFg, syncBg) = syncColors(side.syncPct, sem)

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = heading,
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.primary
            )
            StatusPill(
                text = "Sync ${formatRatioPct(side.syncPct)}",
                textColor = syncFg,
                backgroundColor = syncBg
            )
        }

        TargetProgressMeter(
            label = "Leads",
            achievedText = formatLeadCount(side.leadAchieved),
            targetText = side.leadTarget?.let { formatLeadCount(it) } ?: "N/A",
            pct = side.leadAchPct,
            barColor = leadColor
        )

        TargetProgressMeter(
            label = "Spend",
            achievedText = QlarityFormat.currencyCompact(side.actualSpend, sym),
            targetText = side.budgetAllocated?.let { QlarityFormat.currencyCompact(it, sym) } ?: "N/A",
            pct = side.spendPct,
            barColor = spendColor
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                text = "CRM: ${QlarityFormat.int(side.crm)}",
                style = MaterialTheme.typography.labelSmall,
                color = sem.muted
            )
            Text(
                text = "QL: ${QlarityFormat.int(side.ql)}",
                style = MaterialTheme.typography.labelSmall,
                color = sem.muted
            )
            Text(
                text = "CPL: ${QlarityFormat.currencyExact(side.cpl, sym)}",
                style = MaterialTheme.typography.labelSmall,
                color = sem.muted
            )
        }
    }
}

@Composable
private fun TargetProgressMeter(
    label: String,
    achievedText: String,
    targetText: String,
    pct: Double?,
    barColor: Color
) {
    val sem = QlarityThemeExtras.semantic
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "$label: $achievedText / $targetText",
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = formatRatioPct(pct),
                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                color = if (pct != null) barColor else sem.muted
            )
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(MaterialTheme.colorScheme.surfaceVariant)
        ) {
            val fraction = pct?.toFloat()?.coerceIn(0f, 1f) ?: 0f
            if (fraction > 0f) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(fraction.coerceAtLeast(0.02f))
                        .height(8.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(barColor)
                )
            }
        }
    }
}

@Composable
private fun BrandAchievementComparisonCard(
    items: List<LiveBrandTarget>,
    useFtd: Boolean
) {
    val sem = QlarityThemeExtras.semantic
    val maxPct = (items.maxOfOrNull { (if (useFtd) it.ftd.leadAchPct else it.mtd.leadAchPct) ?: 0.0 } ?: 1.0)
        .coerceAtLeast(1.0)

    QlarityCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SectionHeader(
                title = if (useFtd) "FTD lead achievement by brand" else "MTD lead achievement by brand",
                subtitle = "Relative to prorated target (100% = on target)"
            )
            items.forEach { item ->
                val pct = if (useFtd) item.ftd.leadAchPct else item.mtd.leadAchPct
                val frac = if (pct != null && maxPct > 0.0) (pct / maxPct).toFloat() else 0f
                HorizontalBarRow(
                    label = item.brand.ifBlank { "Unmapped" },
                    valueText = formatRatioPct(pct),
                    fraction = frac,
                    barColor = achievementColor(pct, sem)
                )
            }
            Row(
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                LegendDot(color = sem.good, label = "≥100%")
                LegendDot(color = sem.warn, label = "80–99%")
                LegendDot(color = sem.bad, label = "<80%")
            }
        }
    }
}

@Composable
private fun BrandTargetCard(
    item: LiveBrandTarget,
    mode: TargetsMode,
    cutoffIso: String,
    daysElapsed: Int,
    daysInMonth: Int,
    sym: String
) {
    val sem = QlarityThemeExtras.semantic
    val primaryPct = if (mode == TargetsMode.FTD) item.ftd.leadAchPct else item.mtd.leadAchPct
    val (statusLabel, statusFg, statusBg) = achievementBadge(primaryPct, item.hasTargets, sem)
    val safeTag = item.brand.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]+"), "_")

    QlarityCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("targets_brand_card_$safeTag")
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = item.brand.ifBlank { "Unmapped" },
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = buildMonthlyGoalSummary(item, sym),
                        style = MaterialTheme.typography.labelSmall,
                        color = sem.muted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                StatusPill(text = statusLabel, textColor = statusFg, backgroundColor = statusBg)
            }

            if (mode != TargetsMode.MTD) {
                TargetPeriodBlock(
                    heading = "FTD · ${formatShortDay(cutoffIso)}",
                    side = item.ftd,
                    sym = sym
                )
            }

            if (mode == TargetsMode.BOTH) {
                HorizontalDivider(color = sem.border)
            }

            if (mode != TargetsMode.FTD) {
                TargetPeriodBlock(
                    heading = "MTD · Day $daysElapsed/$daysInMonth",
                    side = item.mtd,
                    sym = sym
                )
            }

            HorizontalDivider(color = sem.border)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                MiniMetric(
                    label = "Target CPL",
                    value = QlarityFormat.currencyExact(item.targetCpl, sym),
                    modifier = Modifier.weight(1f)
                )
                MiniMetric(
                    label = "MTD CPL",
                    value = QlarityFormat.currencyExact(item.actualMtdCpl, sym),
                    modifier = Modifier.weight(1f)
                )
                MiniMetric(
                    label = "CPL Ach",
                    value = formatRatioPct(item.cplAchPct),
                    valueColor = cplAchievementColor(item.cplAchPct, sem),
                    modifier = Modifier.weight(1f)
                )
            }

            if (!item.hasTargets) {
                Text(
                    text = "Set monthly leads, CPL & budget in web Settings › Report targets to track achievement %.",
                    style = MaterialTheme.typography.labelSmall,
                    color = sem.muted
                )
            }
        }
    }
}

@Composable
private fun MiniMetric(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    valueColor: Color = MaterialTheme.colorScheme.onSurface
) {
    val sem = QlarityThemeExtras.semantic
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = sem.muted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold),
            color = valueColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TargetsCutoffDateDialog(
    initialDayIso: String?,
    onDismiss: () -> Unit,
    onSelect: (String?) -> Unit
) {
    val maxDate = remember { LocalDate.now().plusDays(1) }
    val maxMillis = remember(maxDate) {
        maxDate.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
    }
    val initialMillis = remember(initialDayIso) {
        initialDayIso?.takeIf { it.isNotBlank() }?.let {
            runCatching { LocalDate.parse(it).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli() }.getOrNull()
        }
    }
    val pickerState = rememberDatePickerState(
        initialSelectedDateMillis = initialMillis,
        selectableDates = remember(maxDate, maxMillis) {
            object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean = utcTimeMillis <= maxMillis
                override fun isSelectableYear(year: Int): Boolean = year <= maxDate.year
            }
        }
    )

    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                onClick = {
                    val ms = pickerState.selectedDateMillis
                    if (ms != null) {
                        val iso = Instant.ofEpochMilli(ms).atZone(ZoneOffset.UTC).toLocalDate().toString()
                        onSelect(iso)
                    } else {
                        onDismiss()
                    }
                },
                modifier = Modifier.testTag("targets_cutoff_apply_btn")
            ) {
                Text(stringResource(R.string.date_range_apply))
            }
        },
        dismissButton = {
            Row {
                TextButton(
                    onClick = { onSelect(null) },
                    modifier = Modifier.testTag("targets_cutoff_today_btn")
                ) {
                    Text("Today")
                }
                TextButton(
                    onClick = onDismiss,
                    modifier = Modifier.testTag("targets_cutoff_cancel_btn")
                ) {
                    Text(stringResource(R.string.date_range_cancel))
                }
            }
        }
    ) {
        DatePicker(
            state = pickerState,
            title = {
                Text(
                    text = stringResource(R.string.targets_cutoff_picker_title),
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.padding(start = 24.dp, end = 24.dp, top = 16.dp)
                )
            }
        )
    }
}

private fun formatCutoffDisplay(selectedIso: String?, reportCutoff: String?): String {
    val iso = selectedIso?.takeIf { it.isNotBlank() } ?: reportCutoff
    if (iso.isNullOrBlank()) return "Today"
    val todayIso = LocalDate.now().toString()
    return if (selectedIso.isNullOrBlank() && iso == todayIso) "Today (${formatShortDay(iso)})"
    else formatShortDay(iso)
}

private fun formatMonthLabel(ym: String): String {
    if (ym.length < 7) return ym
    return runCatching {
        val date = LocalDate.parse("$ym-01")
        val m = date.month.getDisplayName(TextStyle.SHORT, Locale.US)
        "$m ${date.year}"
    }.getOrDefault(ym)
}

private fun formatLeadCount(value: Double): String {
    val rounded = if (value >= 100.0 || kotlin.math.abs(value - value.roundToLong()) < 0.05) {
        QlarityFormat.int(value.roundToLong())
    } else {
        String.format(Locale.US, "%.1f", value)
    }
    return rounded
}

private fun formatRatioPct(ratio: Double?): String {
    if (ratio == null || !ratio.isFinite()) return "N/A"
    return QlarityFormat.pct(ratio * 100.0, decimals = 0)
}

private fun buildMonthlyGoalSummary(item: LiveBrandTarget, sym: String): String {
    val parts = mutableListOf<String>()
    item.monthlyLeadTarget?.let { parts.add("${formatLeadCount(it)} leads/mo") }
    item.monthlyBudget?.let { parts.add("${QlarityFormat.currencyCompact(it, sym)} budget/mo") }
    return if (parts.isEmpty()) "No monthly target set" else "Monthly goal: ${parts.joinToString(" · ")}"
}

private fun achievementColor(pct: Double?, sem: com.example.ui.theme.SemanticColors): Color = when {
    pct == null || !pct.isFinite() -> sem.muted
    pct >= 1.0 -> sem.good
    pct >= 0.8 -> sem.warn
    else -> sem.bad
}

private fun cplAchievementColor(pct: Double?, sem: com.example.ui.theme.SemanticColors): Color = when {
    pct == null || !pct.isFinite() -> sem.muted
    pct >= 1.0 -> sem.good
    pct >= 0.85 -> sem.warn
    else -> sem.bad
}

private fun spendPacingColor(pct: Double?, sem: com.example.ui.theme.SemanticColors): Color = when {
    pct == null || !pct.isFinite() -> sem.muted
    pct > 1.05 -> sem.bad
    pct >= 0.8 -> sem.good
    else -> sem.warn
}

private fun syncColors(pct: Double?, sem: com.example.ui.theme.SemanticColors): Pair<Color, Color> = when {
    pct == null || !pct.isFinite() -> sem.muted to sem.muted.copy(alpha = 0.14f)
    pct >= 0.95 -> sem.good to sem.goodSoft
    pct >= 0.85 -> sem.warn to sem.warnSoft
    else -> sem.bad to sem.badSoft
}

private fun achievementBadge(
    pct: Double?,
    hasTargets: Boolean,
    sem: com.example.ui.theme.SemanticColors
): Triple<String, Color, Color> = when {
    !hasTargets || pct == null || !pct.isFinite() -> Triple("No target", sem.muted, sem.muted.copy(alpha = 0.14f))
    pct >= 1.0 -> Triple("On track", sem.good, sem.goodSoft)
    pct >= 0.8 -> Triple("Behind", sem.warn, sem.warnSoft)
    else -> Triple("At risk", sem.bad, sem.badSoft)
}
