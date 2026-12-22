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
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.model.AdRowEntity
import com.example.domain.AnalyticsSnapshot
import com.example.domain.QlarityFormat
import com.example.ui.QlarityUiState
import com.example.ui.components.KpiTile
import com.example.ui.components.QlarityCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.MetaBlue
import com.example.ui.theme.QlarityThemeExtras

@Composable
fun CampaignsScreen(
    uiState: QlarityUiState,
    snapshot: AnalyticsSnapshot,
    onSaveAdRow: (AdRowEntity) -> Unit,
    onToggleExcluded: (AdRowEntity) -> Unit,
    onDeleteAdRow: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    val sym = snapshot.workspace.currencySymbol
    var query by remember { mutableStateOf("") }
    var channelFilter by remember { mutableStateOf("All") }
    var showAddDialog by remember { mutableStateOf(false) }

    val filteredRows = remember(uiState.adRows, query, channelFilter, uiState.selectedBrand) {
        uiState.adRows.filter { r ->
            r.monthKey == "2026-11" &&
                (uiState.selectedBrand == null || r.brand == uiState.selectedBrand) &&
                (channelFilter == "All" || r.channel == channelFilter) &&
                (query.isBlank() || r.campaign.contains(query, true) || r.accountName.contains(query, true) || r.ad.contains(query, true))
        }
    }

    Scaffold(
        modifier = modifier.fillMaxSize(),
        containerColor = Color.Transparent,
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showAddDialog = true },
                containerColor = MaterialTheme.colorScheme.secondary,
                contentColor = MaterialTheme.colorScheme.onSecondary,
                modifier = Modifier.testTag("campaigns_add_fab")
            ) {
                Icon(Icons.Filled.Add, contentDescription = stringResource(R.string.campaigns_add))
            }
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .testTag("campaigns_screen"),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                Text("Campaigns & Ads", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
                Text(
                    text = "Meta & Google performance · Exclude results keeps spend in totals",
                    style = MaterialTheme.typography.bodySmall,
                    color = sem.muted
                )
            }

            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiTile(
                        label = "Ad spend",
                        value = QlarityFormat.currencyCompact(snapshot.kpis.spend, sym),
                        modifier = Modifier.weight(1f)
                    )
                    KpiTile(
                        label = "CTR",
                        value = QlarityFormat.pct(snapshot.kpis.ctrPct),
                        subtitle = "CPC ${QlarityFormat.currencyExact(snapshot.kpis.cpc, sym)}",
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            item {
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text(stringResource(R.string.campaigns_search_hint)) },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("campaigns_search_input")
                )
            }

            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("All", "Meta Ads", "Google Ads").forEach { ch ->
                        FilterChip(
                            selected = channelFilter == ch,
                            onClick = { channelFilter = ch },
                            label = { Text(ch) },
                            modifier = Modifier.testTag("campaigns_filter_${ch.lowercase().replace(" ", "_")}")
                        )
                    }
                }
            }

            // Summary cards per campaign
            item {
                Text("Campaign totals", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onBackground)
            }

            items(
                snapshot.campaigns.filter {
                    (channelFilter == "All" || it.channel == channelFilter) &&
                        (query.isBlank() || it.campaign.contains(query, true) || it.accountName.contains(query, true))
                },
                key = { "${it.campaign}|${it.channel}|${it.brand}" }
            ) { c ->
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
                QlarityCard {
                    Column {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(c.campaign, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    text = "${c.brand} · ${c.accountName}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = sem.muted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Spacer(modifier = Modifier.width(8.dp))
                            StatusPill(
                                text = if (c.channel.startsWith("Meta")) "Meta" else "Google",
                                textColor = if (c.channel.startsWith("Meta")) MetaBlue else sem.amberText,
                                backgroundColor = if (c.channel.startsWith("Meta")) MetaBlue.copy(alpha = 0.12f) else sem.amberSoft
                            )
                        }
                        HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 10.dp))
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            MetricMini("Spend", QlarityFormat.currencyCompact(c.spend, sym))
                            MetricMini("Leads", QlarityFormat.int(c.leads))
                            MetricMini("CPL", QlarityFormat.currencyExact(c.cpl, sym))
                            MetricMini("QL", QlarityFormat.int(c.ql))
                            Column(horizontalAlignment = Alignment.End) {
                                Text("CPQL", style = MaterialTheme.typography.labelSmall, color = sem.muted)
                                StatusPill(QlarityFormat.currencyExact(c.cpql, sym), cpqlColor, cpqlBg)
                            }
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = "CTR ${QlarityFormat.pct(c.ctrPct)} · CPC ${QlarityFormat.currencyExact(c.cpc, sym)} · Impressions ${QlarityFormat.int(c.impressions)}",
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.muted
                        )
                    }
                }
            }

            // Underlying Ad Rows (with CRUD controls)
            item {
                Spacer(modifier = Modifier.height(6.dp))
                Text("Ad rows (editable)", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onBackground)
            }

            items(filteredRows, key = { it.id }) { row ->
                QlarityCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(row.ad, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(
                                text = "${row.campaign} · ${QlarityFormat.currencyCompact(row.spend, sym)} · ${QlarityFormat.int(row.results)} leads",
                                style = MaterialTheme.typography.bodySmall,
                                color = sem.muted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            if (row.isExcluded) {
                                Text(
                                    text = "Results excluded (spend kept)",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = sem.warn
                                )
                            }
                        }
                        IconButton(
                            onClick = { onToggleExcluded(row) },
                            modifier = Modifier.testTag("toggle_exclude_${row.id}")
                        ) {
                            Icon(
                                imageVector = if (row.isExcluded) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                                contentDescription = if (row.isExcluded) "Include results" else "Exclude results",
                                tint = if (row.isExcluded) sem.warn else sem.muted,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        IconButton(
                            onClick = { onDeleteAdRow(row.id) },
                            modifier = Modifier.testTag("delete_ad_${row.id}")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.DeleteOutline,
                                contentDescription = stringResource(R.string.cd_delete),
                                tint = sem.bad,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }
            }
        }
    }

    if (showAddDialog) {
        AddAdRowDialog(
            brands = uiState.brands.map { it.name },
            onDismiss = { showAddDialog = false },
            onSave = {
                onSaveAdRow(it)
                showAddDialog = false
            }
        )
    }
}

@Composable
private fun MetricMini(label: String, value: String) {
    val sem = QlarityThemeExtras.semantic
    Column {
        Text(label, style = MaterialTheme.typography.labelSmall, color = sem.muted)
        Text(value, style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold), color = MaterialTheme.colorScheme.onSurface)
    }
}

@Composable
private fun AddAdRowDialog(
    brands: List<String>,
    onDismiss: () -> Unit,
    onSave: (AdRowEntity) -> Unit
) {
    var campaign by remember { mutableStateOf("Retargeting · New Offer") }
    var adName by remember { mutableStateOf("Launch Reel v1") }
    var spendText by remember { mutableStateOf("25000") }
    var leadsText by remember { mutableStateOf("80") }
    var isMeta by remember { mutableStateOf(true) }
    val defaultBrand = brands.firstOrNull() ?: "Brand A Realty"
    var brand by remember { mutableStateOf(defaultBrand) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add campaign ad row") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = isMeta, onClick = { isMeta = true }, label = { Text("Meta Ads") })
                    FilterChip(selected = !isMeta, onClick = { isMeta = false }, label = { Text("Google Ads") })
                }
                OutlinedTextField(value = campaign, onValueChange = { campaign = it }, label = { Text("Campaign") }, singleLine = true)
                OutlinedTextField(value = adName, onValueChange = { adName = it }, label = { Text("Ad name") }, singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = spendText, onValueChange = { spendText = it }, label = { Text("Spend") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = leadsText, onValueChange = { leadsText = it }, label = { Text("Leads") }, singleLine = true, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    brands.take(3).forEach { b ->
                        FilterChip(
                            selected = brand == b,
                            onClick = { brand = b },
                            label = { Text(b.substringBefore(" "), maxLines = 1) }
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val spend = spendText.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0
                    val leads = leadsText.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0
                    onSave(
                        AdRowEntity(
                            channel = if (isMeta) "Meta Ads" else "Google Ads",
                            accountName = if (isMeta) "Meta · Manual Entry" else "Google · Manual Entry",
                            campaign = campaign.trim().ifBlank { "Manual Campaign" },
                            adset = "Manual Ad Set",
                            ad = adName.trim().ifBlank { "Manual Ad" },
                            monthKey = "2026-11",
                            day = "2026-11-30",
                            spend = spend,
                            results = leads,
                            resultIndicator = "actions:lead",
                            impressions = (spend * 3.5).toLong().coerceAtLeast(100),
                            clicks = (leads * 11).toLong().coerceAtLeast(10),
                            brand = brand
                        )
                    )
                },
                modifier = Modifier.testTag("save_ad_row_btn")
            ) {
                Text("Save")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
