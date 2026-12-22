package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DateRangePicker
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDateRangePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.LiveRange
import com.example.ui.theme.QlarityThemeExtras
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit

private val SHORT_MONTHS = listOf(
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
)

fun formatShortDay(iso: String): String {
    if (iso.length < 10) return iso
    val m = iso.substring(5, 7).toIntOrNull() ?: return iso
    val d = iso.substring(8, 10).toIntOrNull() ?: return iso
    return "$d ${SHORT_MONTHS.getOrElse(m - 1) { "" }}"
}

fun formatShortRange(fromIso: String?, toIso: String?): String {
    if (fromIso.isNullOrBlank() || toIso.isNullOrBlank()) return "Custom"
    return if (fromIso == toIso) formatShortDay(fromIso)
    else "${formatShortDay(fromIso)} – ${formatShortDay(toIso)}"
}

private fun isoToUtcMillis(iso: String?): Long? =
    if (iso.isNullOrBlank()) null
    else runCatching { LocalDate.parse(iso).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli() }.getOrNull()

private fun utcMillisToIso(millis: Long): String =
    Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate().toString()

/**
 * Combined Date Range selector (with custom calendar picker) + Brand Name dropdown
 * plus quick preset chips, shared by Live and Overview screens.
 */
@Composable
fun LiveFilterControls(
    selectedRange: LiveRange,
    customFrom: String?,
    customTo: String?,
    activeFrom: String?,
    activeTo: String?,
    brands: List<String>,
    selectedBrand: String?,
    onSelectRange: (LiveRange) -> Unit,
    onSelectCustomRange: (String, String) -> Unit,
    onSelectBrand: (String?) -> Unit,
    modifier: Modifier = Modifier
) {
    var showDateDialog by remember { mutableStateOf(false) }

    val rangeDisplay = when {
        selectedRange == LiveRange.CUSTOM -> formatShortRange(customFrom ?: activeFrom, customTo ?: activeTo)
        !activeFrom.isNullOrBlank() && !activeTo.isNullOrBlank() && selectedRange == LiveRange.TODAY -> formatShortDay(activeTo)
        else -> selectedRange.label
    }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            DateRangeSelectorField(
                value = rangeDisplay,
                onClick = { showDateDialog = true },
                modifier = Modifier
                    .weight(1f)
                    .testTag("date_range_selector_btn")
            )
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
            items(LiveRange.entries) { r ->
                val isSelected = selectedRange == r
                val chipLabel = if (r == LiveRange.CUSTOM && selectedRange == LiveRange.CUSTOM) {
                    formatShortRange(customFrom ?: activeFrom, customTo ?: activeTo)
                } else {
                    r.label
                }
                FilterChip(
                    selected = isSelected,
                    onClick = {
                        if (r == LiveRange.CUSTOM) showDateDialog = true
                        else onSelectRange(r)
                    },
                    label = { Text(chipLabel, maxLines = 1) },
                    leadingIcon = if (r == LiveRange.CUSTOM) {
                        {
                            Icon(
                                imageVector = Icons.Outlined.CalendarMonth,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    } else null,
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.primary,
                        selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                        selectedLeadingIconColor = MaterialTheme.colorScheme.onPrimary
                    ),
                    modifier = Modifier.testTag("live_range_${r.name}")
                )
            }
        }
    }

    if (showDateDialog) {
        QlarityDateRangeDialog(
            initialFromIso = customFrom ?: activeFrom,
            initialToIso = customTo ?: activeTo,
            onDismiss = { showDateDialog = false },
            onApply = { fromIso, toIso ->
                showDateDialog = false
                onSelectCustomRange(fromIso, toIso)
            }
        )
    }
}

@Composable
fun DateRangeSelectorField(
    value: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, sem.border),
        modifier = modifier.heightIn(min = 56.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = Icons.Outlined.CalendarMonth,
                contentDescription = stringResource(R.string.cd_select_date_range),
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(18.dp)
            )
            Spacer(modifier = Modifier.width(8.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = stringResource(R.string.filter_date_range),
                    style = MaterialTheme.typography.labelSmall,
                    color = sem.muted,
                    maxLines = 1
                )
                Text(
                    text = value,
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
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BrandDropdown(
    brands: List<String>,
    selectedBrand: String?,
    onSelect: (String?) -> Unit,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    var expanded by remember { mutableStateOf(false) }
    val allLabel = stringResource(R.string.filter_all_brands)
    val displayText = selectedBrand?.takeIf { it.isNotBlank() } ?: allLabel

    ExposedDropdownMenuBox(
        expanded = expanded,
        onExpandedChange = { expanded = it },
        modifier = modifier
    ) {
        OutlinedTextField(
            value = displayText,
            onValueChange = {},
            readOnly = true,
            singleLine = true,
            label = {
                Text(
                    text = stringResource(R.string.filter_brand),
                    maxLines = 1
                )
            },
            leadingIcon = {
                Icon(
                    imageVector = Icons.Outlined.Storefront,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp)
                )
            },
            trailingIcon = {
                ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded)
            },
            textStyle = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
            shape = RoundedCornerShape(12.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = MaterialTheme.colorScheme.surface,
                unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                focusedBorderColor = MaterialTheme.colorScheme.primary,
                unfocusedBorderColor = sem.border,
                focusedLabelColor = MaterialTheme.colorScheme.primary,
                unfocusedLabelColor = sem.muted
            ),
            modifier = Modifier
                .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                .fillMaxWidth()
                .testTag("brand_dropdown")
        )

        ExposedDropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false }
        ) {
            DropdownMenuItem(
                text = {
                    Text(
                        text = allLabel,
                        fontWeight = if (selectedBrand == null) FontWeight.Bold else FontWeight.Normal,
                        color = if (selectedBrand == null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                    )
                },
                leadingIcon = if (selectedBrand == null) {
                    {
                        Icon(
                            imageVector = Icons.Filled.Check,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                } else null,
                onClick = {
                    expanded = false
                    onSelect(null)
                },
                modifier = Modifier.testTag("brand_dropdown_all")
            )

            brands.forEach { brand ->
                val isSelected = selectedBrand == brand
                DropdownMenuItem(
                    text = {
                        Text(
                            text = brand,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    },
                    leadingIcon = if (isSelected) {
                        {
                            Icon(
                                imageVector = Icons.Filled.Check,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    } else null,
                    onClick = {
                        expanded = false
                        onSelect(brand)
                    },
                    modifier = Modifier.testTag("brand_dropdown_${brand.lowercase().replace(" ", "_")}")
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QlarityDateRangeDialog(
    initialFromIso: String?,
    initialToIso: String?,
    onDismiss: () -> Unit,
    onApply: (String, String) -> Unit
) {
    val sem = QlarityThemeExtras.semantic
    val maxSelectableDate = remember { LocalDate.now().plusDays(1) }
    val maxSelectableMillis = remember(maxSelectableDate) {
        maxSelectableDate.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
    }
    val dateState = rememberDateRangePickerState(
        initialSelectedStartDateMillis = isoToUtcMillis(initialFromIso),
        initialSelectedEndDateMillis = isoToUtcMillis(initialToIso),
        selectableDates = remember(maxSelectableDate, maxSelectableMillis) {
            object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean =
                    utcTimeMillis <= maxSelectableMillis

                override fun isSelectableYear(year: Int): Boolean =
                    year <= maxSelectableDate.year
            }
        }
    )

    val startMs = dateState.selectedStartDateMillis
    val endMs = dateState.selectedEndDateMillis
    val spanDays = if (startMs != null && endMs != null) {
        val s = Instant.ofEpochMilli(startMs).atZone(ZoneOffset.UTC).toLocalDate()
        val e = Instant.ofEpochMilli(endMs).atZone(ZoneOffset.UTC).toLocalDate()
        ChronoUnit.DAYS.between(s, e) + 1
    } else null

    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                enabled = startMs != null && endMs != null,
                onClick = {
                    if (startMs != null && endMs != null) {
                        onApply(utcMillisToIso(startMs), utcMillisToIso(endMs))
                    }
                },
                modifier = Modifier.testTag("date_range_apply_btn")
            ) {
                Text(stringResource(R.string.date_range_apply))
            }
        },
        dismissButton = {
            TextButton(
                onClick = onDismiss,
                modifier = Modifier.testTag("date_range_cancel_btn")
            ) {
                Text(stringResource(R.string.date_range_cancel))
            }
        }
    ) {
        DateRangePicker(
            state = dateState,
            title = {
                Text(
                    text = stringResource(R.string.date_range_picker_title),
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.padding(start = 24.dp, end = 24.dp, top = 16.dp)
                )
            },
            headline = {
                Column(modifier = Modifier.padding(start = 24.dp, end = 24.dp, bottom = 12.dp)) {
                    val label = if (startMs != null && endMs != null) {
                        "${formatShortDay(utcMillisToIso(startMs))} – ${formatShortDay(utcMillisToIso(endMs))}"
                    } else if (startMs != null) {
                        "${formatShortDay(utcMillisToIso(startMs))} – Pick end date"
                    } else {
                        "Pick start and end date"
                    }
                    Text(
                        text = label,
                        style = MaterialTheme.typography.titleLarge,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    val hint = when {
                        spanDays != null && spanDays > 92L -> "$spanDays days selected (server limits to latest 92 days)"
                        spanDays != null -> "$spanDays ${if (spanDays == 1L) "day" else "days"} selected"
                        else -> stringResource(R.string.date_range_limit_hint)
                    }
                    Text(
                        text = hint,
                        style = MaterialTheme.typography.labelSmall,
                        color = if (spanDays != null && spanDays > 92L) sem.warn else sem.muted
                    )
                }
            },
            showModeToggle = false,
            modifier = Modifier
                .fillMaxWidth()
                .height(460.dp)
        )
    }
}
