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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import com.example.data.model.CrmLeadEntity
import com.example.domain.AnalyticsSnapshot
import com.example.domain.QlarityFormat
import com.example.ui.QlarityUiState
import com.example.ui.components.HorizontalBarRow
import com.example.ui.components.KpiTile
import com.example.ui.components.QlarityCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.QlarityThemeExtras
import java.util.Locale

@Composable
fun LeadsScreen(
    uiState: QlarityUiState,
    snapshot: AnalyticsSnapshot,
    onSaveLead: (CrmLeadEntity) -> Unit,
    onUpdateLeadStatus: (CrmLeadEntity, String) -> Unit,
    onDeleteLead: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val sem = QlarityThemeExtras.semantic
    val sym = snapshot.workspace.currencySymbol
    var query by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("All") }
    var showAddLead by remember { mutableStateOf(false) }

    val statusNames = uiState.statusConfigs.map { it.statusName }
    val filteredLeads = remember(uiState.leads, query, statusFilter, uiState.selectedBrand) {
        uiState.leads.asSequence()
            .filter { !it.isRepeat && it.monthKey == "2026-11" }
            .filter { uiState.selectedBrand == null || it.brand == uiState.selectedBrand }
            .filter { statusFilter == "All" || it.status == statusFilter }
            .filter {
                query.isBlank() || it.leadName.contains(query, true) ||
                    it.leadId.contains(query, true) || it.owner.contains(query, true)
            }
            .take(40)
            .toList()
    }

    Scaffold(
        modifier = modifier.fillMaxSize(),
        containerColor = Color.Transparent,
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showAddLead = true },
                containerColor = MaterialTheme.colorScheme.secondary,
                contentColor = MaterialTheme.colorScheme.onSecondary,
                modifier = Modifier.testTag("leads_add_fab")
            ) {
                Icon(Icons.Filled.Add, contentDescription = stringResource(R.string.leads_add_lead))
            }
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .testTag("leads_screen"),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            item {
                Text("Leads & Funnel", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
                Text(
                    text = "${snapshot.workspace.crmName} leads · ${snapshot.kpis.repeatLeadsExcluded} repeat leads excluded",
                    style = MaterialTheme.typography.bodySmall,
                    color = sem.muted
                )
            }

            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiTile(
                        label = "Qualified leads",
                        value = QlarityFormat.int(snapshot.kpis.qualifiedLeads),
                        subtitle = "${QlarityFormat.pct(snapshot.kpis.qlRatePct)} rate",
                        modifier = Modifier.weight(1f)
                    )
                    KpiTile(
                        label = "Median first call",
                        value = if (snapshot.medianFirstCallMin != null) "${snapshot.medianFirstCallMin.toInt()} min" else "N/A",
                        subtitle = "SLA ${snapshot.workspace.slaMinutes} min",
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            // Funnel Card
            item {
                QlarityCard {
                    Column {
                        Text(stringResource(R.string.leads_funnel_title), style = MaterialTheme.typography.titleMedium)
                        Spacer(modifier = Modifier.height(10.dp))
                        snapshot.funnel.forEach { step ->
                            HorizontalBarRow(
                                label = step.label,
                                valueText = QlarityFormat.int(step.count),
                                fraction = (step.pctOfTotal / 100.0).toFloat(),
                                barColor = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.padding(vertical = 4.dp)
                            )
                        }
                    }
                }
            }

            // Status Distribution Card
            item {
                QlarityCard {
                    Column {
                        Text(stringResource(R.string.leads_status_dist), style = MaterialTheme.typography.titleMedium)
                        Spacer(modifier = Modifier.height(10.dp))
                        val maxBucket = (snapshot.statusDistribution.maxOfOrNull { it.count } ?: 1).coerceAtLeast(1)
                        snapshot.statusDistribution.forEach { b ->
                            val color = when (b.kind) {
                                "qualified" -> sem.good
                                "unreachable" -> sem.warn
                                "junk" -> sem.bad
                                else -> sem.muted.copy(alpha = 0.65f)
                            }
                            HorizontalBarRow(
                                label = b.label,
                                valueText = QlarityFormat.int(b.count),
                                fraction = b.count.toFloat() / maxBucket.toFloat(),
                                barColor = color,
                                modifier = Modifier.padding(vertical = 4.dp)
                            )
                        }
                    }
                }
            }

            // Owner TAT / Call Speed
            item {
                QlarityCard {
                    Column {
                        Text("Call speed (TAT) by owner", style = MaterialTheme.typography.titleMedium)
                        Spacer(modifier = Modifier.height(8.dp))
                        snapshot.ownerTat.forEachIndexed { idx, row ->
                            if (idx > 0) HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 6.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text(row.owner, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold))
                                    Text(
                                        text = "${row.leadCount} leads · ${row.uncalledCount} pending call",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = sem.muted
                                    )
                                }
                                StatusPill(
                                    text = if (row.medianCallMin != null) "${row.medianCallMin.toInt()}m median" else "N/A",
                                    textColor = if ((row.medianCallMin ?: 0.0) <= snapshot.workspace.slaMinutes) sem.good else sem.warn,
                                    backgroundColor = if ((row.medianCallMin ?: 0.0) <= snapshot.workspace.slaMinutes) sem.goodSoft else sem.warnSoft
                                )
                            }
                        }
                    }
                }
            }

            // Search & Filter CRM Lead Rows
            item {
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Search lead name, ID, or owner") },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("leads_search_input")
                )
            }

            item {
                Text(
                    text = "Recent CRM leads (showing ${filteredLeads.size} of ${snapshot.kpis.crmLeads})",
                    style = MaterialTheme.typography.titleMedium
                )
            }

            items(filteredLeads, key = { it.leadId }) { lead ->
                var expanded by remember { mutableStateOf(false) }
                QlarityCard {
                    Column {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(lead.leadName, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    text = "${lead.leadId} · ${lead.brand} · ${lead.owner}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = sem.muted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            IconButton(onClick = { onDeleteLead(lead.leadId) }) {
                                Icon(Icons.Filled.DeleteOutline, contentDescription = stringResource(R.string.cd_delete), tint = sem.bad, modifier = Modifier.size(19.dp))
                            }
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Path: ${lead.touchesCsv.replace("|", " → ")}",
                                style = MaterialTheme.typography.labelSmall,
                                color = sem.muted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Spacer(modifier = Modifier.padding(4.dp))
                            Column {
                                OutlinedButton(
                                    onClick = { expanded = true },
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text(lead.status.substringBefore(" ·"), style = MaterialTheme.typography.labelSmall, maxLines = 1)
                                }
                                DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                                    statusNames.forEach { st ->
                                        DropdownMenuItem(
                                            text = { Text(st) },
                                            onClick = {
                                                onUpdateLeadStatus(lead, st)
                                                expanded = false
                                            }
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

    if (showAddLead) {
        AddLeadDialog(
            brands = uiState.brands.map { it.name },
            statuses = statusNames,
            onDismiss = { showAddLead = false },
            onSave = {
                onSaveLead(it)
                showAddLead = false
            }
        )
    }
}

@Composable
private fun AddLeadDialog(
    brands: List<String>,
    statuses: List<String>,
    onDismiss: () -> Unit,
    onSave: (CrmLeadEntity) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var owner by remember { mutableStateOf("Kiran Rao") }
    var brand by remember { mutableStateOf(brands.firstOrNull() ?: "Brand A Realty") }
    var status by remember { mutableStateOf(statuses.firstOrNull() ?: "Interested") }
    var isMeta by remember { mutableStateOf(true) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add CRM lead") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Lead name") }, singleLine = true)
                OutlinedTextField(value = owner, onValueChange = { owner = it }, label = { Text("Owner") }, singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = isMeta, onClick = { isMeta = true }, label = { Text("Meta Ads") })
                    FilterChip(selected = !isMeta, onClick = { isMeta = false }, label = { Text("Google Ads") })
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    brands.take(3).forEach { b ->
                        FilterChip(selected = brand == b, onClick = { brand = b }, label = { Text(b.substringBefore(" ")) })
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    statuses.take(2).forEach { st ->
                        FilterChip(selected = status == st, onClick = { status = st }, label = { Text(st.substringBefore(" ")) })
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val id = "LD-M-${(System.currentTimeMillis() % 100000).toString().padStart(5, '0')}"
                    val ch = if (isMeta) "Meta Ads" else "Google Ads"
                    val camp = when {
                        brand.contains("A") && isMeta -> "Lead Gen · Brand A"
                        brand.contains("A") -> "Search · Brand terms"
                        brand.contains("B") && isMeta -> "Retargeting · Brand B"
                        brand.contains("B") -> "Search · Clinics Near Me"
                        isMeta -> "Video · Brand C"
                        else -> "Performance Max"
                    }
                    onSave(
                        CrmLeadEntity(
                            leadId = id,
                            leadName = name.trim().ifBlank { "New Prospect" },
                            createdOn = "2026-11-30",
                            monthKey = "2026-11",
                            leadSource = if (isMeta) "Facebook Lead Form" else "Google Search Form",
                            channel = ch,
                            campaign = camp,
                            status = status,
                            brand = brand,
                            owner = owner.trim().ifBlank { "Unassigned" },
                            manager = "Amit Shah",
                            firstCallMinutes = 12.0,
                            isRepeat = false,
                            touchesCsv = "Organic search|$ch"
                        )
                    )
                },
                modifier = Modifier.testTag("save_lead_btn")
            ) {
                Text("Save")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}
