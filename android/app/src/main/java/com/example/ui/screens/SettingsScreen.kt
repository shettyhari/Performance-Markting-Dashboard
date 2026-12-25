package com.example.ui.screens

import androidx.compose.foundation.Image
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.InstallMobile
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.DisposableEffect
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.BuildConfig
import com.example.R
import com.example.data.model.BrandEntity
import com.example.data.model.StatusConfigEntity
import com.example.domain.QlarityFormat
import com.example.ui.LivePhase
import com.example.ui.LiveUiState
import com.example.ui.QlarityUiState
import com.example.ui.components.QlarityCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.QlarityThemeExtras
import java.text.DateFormat
import java.util.Date

@Composable
fun SettingsScreen(
    uiState: QlarityUiState,
    liveState: LiveUiState,
    onToggleDarkMode: () -> Unit,
    onSaveWorkspace: (name: String, crmName: String, currencyCode: String, currencySymbol: String, workStart: Int, workEnd: Int, slaMin: Int) -> Unit,
    onSaveBrand: (BrandEntity) -> Unit,
    onDeleteBrand: (Int) -> Unit,
    onToggleStatusSale: (StatusConfigEntity) -> Unit,
    onCycleStatusKind: (StatusConfigEntity) -> Unit,
    onClearLocalData: () -> Unit,
    onGoLive: () -> Unit,
    onSyncWorkspace: () -> Unit,
    onCheckUpdate: () -> Unit,
    onInstallUpdate: () -> Unit,
    onCancelUpdateDownload: () -> Unit,
    onResumeFromSettings: () -> Unit,
    modifier: Modifier = Modifier
) {
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                onResumeFromSettings()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    val sem = QlarityThemeExtras.semantic
    val uriHandler = LocalUriHandler.current
    val ws = uiState.workspace
    var wsName by remember(ws.name) { mutableStateOf(ws.name) }
    var crmName by remember(ws.crmName) { mutableStateOf(ws.crmName) }
    var currencyCode by remember(ws.currencyCode) { mutableStateOf(ws.currencyCode) }
    var currencySymbol by remember(ws.currencySymbol) { mutableStateOf(ws.currencySymbol) }
    var slaText by remember(ws.slaMinutes) { mutableStateOf(ws.slaMinutes.toString()) }
    var showAddBrand by remember { mutableStateOf(false) }

    val liveDash = liveState.data
    val isLiveConnected = liveState.phase == LivePhase.READY && liveState.workspace != null

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("settings_screen"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("Settings", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
            Text("Workspace configuration, brands, deal values & QL rules", style = MaterialTheme.typography.bodySmall, color = sem.muted)
        }

        // Appearance Toggle
        item {
            QlarityCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.DarkMode, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Spacer(modifier = Modifier.width(12.dp))
                        Column {
                            Text("Dark theme", style = MaterialTheme.typography.titleSmall)
                            Text("Deep navy night dashboard", style = MaterialTheme.typography.bodySmall, color = sem.muted)
                        }
                    }
                    Switch(
                        checked = ws.darkMode,
                        onCheckedChange = { onToggleDarkMode() },
                        modifier = Modifier.testTag("settings_dark_mode_switch")
                    )
                }
            }
        }

        // Live Workspace Status & Integrations
        item {
            QlarityCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(stringResource(R.string.settings_integrations), style = MaterialTheme.typography.titleMedium)
                        if (isLiveConnected) {
                            StatusPill(stringResource(R.string.live_badge), sem.good, sem.goodSoft)
                        } else {
                            StatusPill("Not signed in", sem.muted, MaterialTheme.colorScheme.surfaceVariant)
                        }
                    }

                    if (isLiveConnected) {
                        val activeWs = liveState.workspace!!
                        Text(
                            text = "Connected to ${activeWs.name} (${liveState.email})",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Role: ${activeWs.role.ifBlank { "Member" }} · Plan: ${activeWs.plan.ifBlank { "Standard" }}",
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.muted
                        )
                        if (liveDash?.lastMetaSync != null || liveDash?.lastCrmSync != null) {
                            Text(
                                text = "Last sync · Meta: ${liveDash.lastMetaSync ?: "—"} · ${liveDash.crmName}: ${liveDash.lastCrmSync ?: "—"}",
                                style = MaterialTheme.typography.labelSmall,
                                color = sem.muted
                            )
                        }
                    } else {
                        Text(
                            text = "Sign in on the Live tab to sync your workspace's ad accounts and CRM funnel.",
                            style = MaterialTheme.typography.bodySmall,
                            color = sem.muted
                        )
                        Button(onClick = onGoLive, modifier = Modifier.testTag("settings_go_live_btn")) {
                            Text(stringResource(R.string.empty_go_live))
                        }
                    }

                    HorizontalDivider(color = sem.border)

                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Image(painterResource(R.drawable.img_partner_telecrm), contentDescription = "TeleCRM", modifier = Modifier.size(28.dp).clip(RoundedCornerShape(6.dp)))
                            Spacer(modifier = Modifier.width(10.dp))
                            Text("TeleCRM", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold))
                        }
                        StatusPill(
                            if (liveDash?.crmName?.contains("tele", true) == true) "Active" else "Workspace connector",
                            if (liveDash?.crmName?.contains("tele", true) == true) sem.good else sem.muted,
                            if (liveDash?.crmName?.contains("tele", true) == true) sem.goodSoft else MaterialTheme.colorScheme.surfaceVariant
                        )
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Image(painterResource(R.drawable.img_partner_leadsquared), contentDescription = "LeadSquared", modifier = Modifier.size(28.dp).clip(RoundedCornerShape(6.dp)))
                            Spacer(modifier = Modifier.width(10.dp))
                            Text("LeadSquared", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold))
                        }
                        StatusPill(
                            if (liveDash?.crmName?.contains("squared", true) == true) "Active" else "Workspace connector",
                            if (liveDash?.crmName?.contains("squared", true) == true) sem.good else sem.muted,
                            if (liveDash?.crmName?.contains("squared", true) == true) sem.goodSoft else MaterialTheme.colorScheme.surfaceVariant
                        )
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Meta Ads & Google Ads", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold))
                        StatusPill(
                            if (isLiveConnected) "Synced via web" else "Not connected",
                            if (isLiveConnected) sem.good else sem.muted,
                            if (isLiveConnected) sem.goodSoft else MaterialTheme.colorScheme.surfaceVariant
                        )
                    }
                }
            }
        }

        // App Updates & Web Sync
        item {
            val rel = liveState.latestRelease
            val lastSyncText = liveState.loadedAtMs?.let {
                DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(it))
            }
            QlarityCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.SystemUpdate, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.settings_app_updates), style = MaterialTheme.typography.titleMedium)
                        }
                        StatusPill(
                            "v${BuildConfig.VERSION_NAME}",
                            if (liveState.updateAvailable) sem.amberText else sem.good,
                            if (liveState.updateAvailable) sem.amberSoft else sem.goodSoft
                        )
                    }
                    Text(
                        text = "Installed: v${BuildConfig.VERSION_NAME} (build ${BuildConfig.VERSION_CODE})" +
                            (lastSyncText?.let { " · Synced $it" } ?: ""),
                        style = MaterialTheme.typography.bodySmall,
                        color = sem.muted
                    )
                    val feats = liveDash?.features
                    if (feats != null) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                            StatusPill("Live sync", sem.good, sem.goodSoft)
                            if (feats.salesTracking) StatusPill("Sales", sem.good, sem.goodSoft)
                            if (feats.aiInsights) StatusPill("AI", sem.good, sem.goodSoft)
                            if (feats.reportBuilder) StatusPill("Reports", sem.good, sem.goodSoft)
                        }
                    }
                    if (!liveState.updateMessage.isNullOrBlank()) {
                        Text(
                            text = liveState.updateMessage,
                            style = MaterialTheme.typography.bodySmall,
                            color = if (liveState.updateAvailable) sem.amberText else MaterialTheme.colorScheme.onSurface
                        )
                    }
                    if (rel != null && rel.releaseNotes.isNotBlank()) {
                        Text(
                            text = "Latest release (v${rel.versionName}): ${rel.releaseNotes}",
                            style = MaterialTheme.typography.labelSmall,
                            color = sem.muted
                        )
                    }
                    if (liveState.downloadingUpdate) {
                        val progress = liveState.downloadProgress
                        val dlMb = liveState.downloadedBytes / (1024.0 * 1024.0)
                        val totMb = liveState.totalDownloadBytes?.takeIf { it > 0L }?.let { it / (1024.0 * 1024.0) }
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            if (progress != null) {
                                LinearProgressIndicator(
                                    progress = { progress },
                                    modifier = Modifier.fillMaxWidth()
                                )
                            } else {
                                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = if (totMb != null) {
                                        String.format(java.util.Locale.US, "%.1f MB / %.1f MB", dlMb, totMb)
                                    } else {
                                        String.format(java.util.Locale.US, "%.1f MB downloaded", dlMb)
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = sem.muted
                                )
                                TextButton(
                                    onClick = onCancelUpdateDownload,
                                    modifier = Modifier.testTag("settings_cancel_download_btn")
                                ) {
                                    Text(stringResource(R.string.action_cancel_download))
                                }
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = onSyncWorkspace,
                            enabled = !liveState.busy,
                            modifier = Modifier.weight(1f).testTag("settings_sync_web_btn")
                        ) {
                            Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(stringResource(R.string.action_sync_web), maxLines = 1)
                        }
                        OutlinedButton(
                            onClick = onCheckUpdate,
                            enabled = !liveState.checkingUpdate && !liveState.downloadingUpdate,
                            modifier = Modifier.weight(1f).testTag("settings_check_update_btn")
                        ) {
                            if (liveState.checkingUpdate || liveState.downloadingUpdate) {
                                CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                            } else {
                                Text(stringResource(R.string.action_check_update), maxLines = 1)
                            }
                        }
                    }
                    if (!liveState.downloadingUpdate && liveState.updateAvailable) {
                        val apkReady = !liveState.downloadedApkPath.isNullOrBlank()
                        Button(
                            onClick = onInstallUpdate,
                            modifier = Modifier.fillMaxWidth().testTag("settings_download_update_btn")
                        ) {
                            Icon(
                                if (apkReady) Icons.Filled.InstallMobile else Icons.Filled.Download,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            val label = when {
                                liveState.needsInstallPermission -> stringResource(R.string.action_allow_install)
                                apkReady -> stringResource(R.string.action_install_update)
                                else -> stringResource(R.string.action_download_update)
                            }
                            Text("$label${rel?.let { " (v${it.versionName})" }.orEmpty()}")
                        }
                        if (rel?.downloadUrl != null) {
                            TextButton(
                                onClick = { uriHandler.openUri(rel.downloadUrl) },
                                modifier = Modifier.align(Alignment.CenterHorizontally).testTag("settings_open_browser_update_btn")
                            ) {
                                Text(stringResource(R.string.action_open_browser))
                            }
                        }
                    }
                    Text(
                        text = "Check update checks the web server, downloads any newer APK automatically, and opens the Android installer.",
                        style = MaterialTheme.typography.labelSmall,
                        color = sem.muted
                    )
                }
            }
        }

        // Local Workspace Configuration
        item {
            QlarityCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(stringResource(R.string.settings_workspace), style = MaterialTheme.typography.titleMedium)
                    OutlinedTextField(value = wsName, onValueChange = { wsName = it }, label = { Text("Workspace name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = crmName, onValueChange = { crmName = it }, label = { Text("CRM name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("INR" to "₹", "USD" to "$", "AED" to "AED ").forEach { (code, sym) ->
                            FilterChip(
                                selected = currencyCode == code,
                                onClick = { currencyCode = code; currencySymbol = sym },
                                label = { Text(code) }
                            )
                        }
                    }
                    OutlinedTextField(value = slaText, onValueChange = { slaText = it }, label = { Text("Speed-to-Lead SLA (minutes)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Button(
                        onClick = {
                            onSaveWorkspace(
                                wsName, crmName, currencyCode, currencySymbol,
                                ws.workStartHour, ws.workEndHour, slaText.toIntOrNull() ?: ws.slaMinutes
                            )
                        },
                        modifier = Modifier.testTag("settings_save_workspace_btn")
                    ) {
                        Text("Save workspace")
                    }
                }
            }
        }

        // Brands & Deal Values
        item {
            QlarityCard {
                Column {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(stringResource(R.string.settings_brands), style = MaterialTheme.typography.titleMedium)
                        OutlinedButton(onClick = { showAddBrand = true }, modifier = Modifier.testTag("settings_add_brand_btn")) {
                            Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Add")
                        }
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "Est. revenue = sales × deal value (always labelled as estimate).",
                        style = MaterialTheme.typography.labelSmall,
                        color = sem.muted
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    if (uiState.brands.isEmpty()) {
                        Text(
                            text = "No local brands configured yet. Add one to track local campaign entries by brand.",
                            style = MaterialTheme.typography.bodySmall,
                            color = sem.muted
                        )
                    } else {
                        uiState.brands.forEachIndexed { idx, brand ->
                            if (idx > 0) HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(brand.name, style = MaterialTheme.typography.titleSmall)
                                    Text(
                                        text = "Deal value ${QlarityFormat.currencyExact(brand.dealValue, ws.currencySymbol)} · Target CPL ${QlarityFormat.currencyExact(brand.targetCpl, ws.currencySymbol)}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = sem.muted
                                    )
                                }
                                IconButton(onClick = { onDeleteBrand(brand.id) }) {
                                    Icon(Icons.Filled.DeleteOutline, contentDescription = stringResource(R.string.cd_delete), tint = sem.bad, modifier = Modifier.size(19.dp))
                                }
                            }
                        }
                    }
                }
            }
        }

        // QL & Sale Statuses
        item {
            QlarityCard {
                Column {
                    Text(stringResource(R.string.settings_ql_statuses), style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = "Check 'Sale' to count as revenue. Tap badge to cycle qualification type.",
                        style = MaterialTheme.typography.labelSmall,
                        color = sem.muted
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    if (uiState.statusConfigs.isEmpty()) {
                        Text(
                            text = "No local status rules configured.",
                            style = MaterialTheme.typography.bodySmall,
                            color = sem.muted
                        )
                    } else {
                        uiState.statusConfigs.forEachIndexed { idx, cfg ->
                            if (idx > 0) HorizontalDivider(color = sem.border, modifier = Modifier.padding(vertical = 6.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(cfg.statusName, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
                                    TextButton(onClick = { onCycleStatusKind(cfg) }, contentPadding = PaddingValues(0.dp)) {
                                        StatusPill(
                                            text = cfg.kind.uppercase(),
                                            textColor = when (cfg.kind) {
                                                "qualified" -> sem.good
                                                "junk" -> sem.bad
                                                else -> sem.muted
                                            },
                                            backgroundColor = when (cfg.kind) {
                                                "qualified" -> sem.goodSoft
                                                "junk" -> sem.badSoft
                                                else -> MaterialTheme.colorScheme.surfaceVariant
                                            }
                                        )
                                    }
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("Sale", style = MaterialTheme.typography.labelSmall, color = sem.muted)
                                    Checkbox(
                                        checked = cfg.countsAsSale,
                                        onCheckedChange = { onToggleStatusSale(cfg) }
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Plan & Local Storage Management
        item {
            val activePlan = liveDash?.plan?.ifBlank { null } ?: liveState.workspace?.plan?.ifBlank { null } ?: ws.planName
            QlarityCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column {
                            Text(stringResource(R.string.settings_plan), style = MaterialTheme.typography.titleMedium)
                            Text("Plan: $activePlan · ${uiState.brands.size} local brands", style = MaterialTheme.typography.bodySmall, color = sem.muted)
                        }
                        StatusPill(activePlan.uppercase(), sem.good, sem.goodSoft)
                    }
                    OutlinedButton(
                        onClick = onClearLocalData,
                        modifier = Modifier.fillMaxWidth().testTag("settings_clear_local_btn")
                    ) {
                        Icon(Icons.Filled.DeleteOutline, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(stringResource(R.string.settings_clear_local))
                    }
                }
            }
        }
    }

    if (showAddBrand) {
        var name by remember { mutableStateOf("") }
        var dealVal by remember { mutableStateOf("") }
        var targetCpl by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showAddBrand = false },
            title = { Text("Add brand") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        label = { Text("Brand name") },
                        placeholder = { Text("e.g., Retail North") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = dealVal,
                        onValueChange = { dealVal = it },
                        label = { Text("Avg. deal value") },
                        placeholder = { Text("Optional") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = targetCpl,
                        onValueChange = { targetCpl = it },
                        label = { Text("Target CPL") },
                        placeholder = { Text("Optional") },
                        singleLine = true
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    if (name.isNotBlank()) {
                        onSaveBrand(
                            BrandEntity(
                                name = name.trim(),
                                dealValue = dealVal.toDoubleOrNull(),
                                targetCpl = targetCpl.toDoubleOrNull(),
                                keywordRule = name.trim().lowercase()
                            )
                        )
                    }
                    showAddBrand = false
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showAddBrand = false }) { Text("Cancel") } }
        )
    }
}
