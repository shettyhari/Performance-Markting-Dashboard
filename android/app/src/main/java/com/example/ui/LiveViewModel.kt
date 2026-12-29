package com.example.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.BuildConfig
import com.example.data.remote.AppReleaseInfo
import com.example.data.remote.AppUpdateInstaller
import com.example.data.remote.LiveApiException
import com.example.data.remote.LiveDashboard
import com.example.data.remote.LiveDrillResult
import com.example.data.remote.LiveSessionStore
import com.example.data.remote.LiveTargetReport
import com.example.data.remote.LiveWorkspace
import com.example.data.remote.QlarityLiveApi
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import java.time.LocalDate
import java.time.temporal.ChronoUnit

enum class LivePhase { SIGNED_OUT, PICK_WORKSPACE, READY }

/** Date ranges, counted in the workspace's own time zone by the server. */
enum class LiveRange(val label: String, val days: Int) {
    TODAY("Today", 1),
    D7("7 days", 7),
    D30("30 days", 30),
    D90("90 days", 90),
    CUSTOM("Custom", 0)
}

enum class TargetsMode(val label: String) {
    BOTH("Both"),
    FTD("FTD"),
    MTD("MTD")
}

data class LiveUiState(
    val phase: LivePhase = LivePhase.SIGNED_OUT,
    val email: String = "",
    val busy: Boolean = false,
    val error: String? = null,
    val workspaces: List<LiveWorkspace> = emptyList(),
    val workspace: LiveWorkspace? = null,
    val range: LiveRange = LiveRange.D30,
    val customFrom: String? = null,
    val customTo: String? = null,
    val brand: String? = null,
    val data: LiveDashboard? = null,
    val loadedAtMs: Long? = null,
    val targetReport: LiveTargetReport? = null,
    val targetsBusy: Boolean = false,
    val targetsError: String? = null,
    val targetsCutoffDay: String? = null,
    val targetsMode: TargetsMode = TargetsMode.BOTH,
    val targetsLoadedAtMs: Long? = null,
    val checkingUpdate: Boolean = false,
    val downloadingUpdate: Boolean = false,
    val downloadProgress: Float? = null,
    val downloadedBytes: Long = 0L,
    val totalDownloadBytes: Long? = null,
    val downloadedApkPath: String? = null,
    val needsInstallPermission: Boolean = false,
    val latestRelease: AppReleaseInfo? = null,
    val updateAvailable: Boolean = false,
    val updateMessage: String? = null,
    val drillCampaign: String? = null,
    val drillAdset: String? = null,
    val drillAdsets: LiveDrillResult? = null,
    val drillAds: LiveDrillResult? = null,
    val drillBusy: Boolean = false,
    val drillError: String? = null
)

class LiveViewModel(app: Application) : AndroidViewModel(app) {

    private val store = LiveSessionStore(app)
    private val api = QlarityLiveApi()
    private val _state = MutableStateFlow(LiveUiState(email = store.email))
    val state: StateFlow<LiveUiState> = _state.asStateFlow()
    private var loadJob: Job? = null
    private var targetsJob: Job? = null
    private var drillJob: Job? = null
    private var updateJob: Job? = null
    private var pendingInstallAfterPermission: Boolean = false

    init {
        if (store.token != null) restore()
    }

    /** Signed in earlier on this phone: list the workspaces again and reopen the last one. */
    private fun restore() {
        val token = store.token ?: return
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try {
                val list = api.workspaces(token)
                val last = list.firstOrNull { it.id == store.workspaceId } ?: list.singleOrNull()
                _state.update {
                    it.copy(busy = false, workspaces = list, workspace = last,
                        phase = if (last != null) LivePhase.READY else LivePhase.PICK_WORKSPACE)
                }
                if (last != null) {
                    load()
                    loadTargets()
                }
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                handle(e as? LiveApiException ?: LiveApiException("Couldn't read Qlarity's answer. Try again."))
            }
        }
    }

    fun signIn(email: String, password: String) {
        if (email.isBlank() || password.isEmpty()) {
            _state.update { it.copy(error = "Enter your email and password.") }
            return
        }
        _state.update { it.copy(busy = true, error = null, email = email.trim()) }
        viewModelScope.launch {
            try {
                val token = api.login(email, password)
                store.saveLogin(token, email.trim().lowercase())
                val list = api.workspaces(token)
                if (list.isEmpty()) {
                    _state.update { it.copy(busy = false, phase = LivePhase.PICK_WORKSPACE, workspaces = list,
                        error = "This login isn't a member of any active workspace yet.") }
                    return@launch
                }
                val only = list.singleOrNull()
                if (only != null) store.saveWorkspace(only.id)
                _state.update {
                    it.copy(busy = false, workspaces = list, workspace = only,
                        phase = if (only != null) LivePhase.READY else LivePhase.PICK_WORKSPACE)
                }
                if (only != null) {
                    load()
                    loadTargets()
                }
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                handle(e as? LiveApiException ?: LiveApiException("Couldn't read Qlarity's answer. Try again."))
            }
        }
    }

    fun pickWorkspace(ws: LiveWorkspace) {
        store.saveWorkspace(ws.id)
        targetsJob?.cancel()
        drillJob?.cancel()
        _state.update {
            it.copy(
                workspace = ws,
                phase = LivePhase.READY,
                brand = null,
                data = null,
                targetReport = null,
                targetsCutoffDay = null,
                targetsError = null,
                drillCampaign = null,
                drillAdset = null,
                drillAdsets = null,
                drillAds = null,
                drillBusy = false,
                drillError = null,
                error = null
            )
        }
        load()
        loadTargets()
    }

    fun changeWorkspace() {
        loadJob?.cancel()
        targetsJob?.cancel()
        drillJob?.cancel()
        _state.update {
            it.copy(
                phase = LivePhase.PICK_WORKSPACE,
                busy = false,
                targetsBusy = false,
                drillBusy = false,
                drillCampaign = null,
                drillAdset = null,
                drillAdsets = null,
                drillAds = null,
                drillError = null,
                error = null
            )
        }
    }

    fun selectRange(r: LiveRange) {
        if (r == LiveRange.CUSTOM) return
        if (r == _state.value.range && _state.value.customFrom == null && _state.value.customTo == null) return
        _state.update { it.copy(range = r, customFrom = null, customTo = null) }
        load()
    }

    fun selectCustomRange(fromIso: String, toIso: String) {
        val parsedFrom = runCatching { LocalDate.parse(fromIso) }.getOrNull() ?: return
        val parsedTo = runCatching { LocalDate.parse(toIso) }.getOrNull() ?: return
        val orderedStart = if (parsedFrom.isAfter(parsedTo)) parsedTo else parsedFrom
        val orderedEnd = if (parsedFrom.isAfter(parsedTo)) parsedFrom else parsedTo
        val span = ChronoUnit.DAYS.between(orderedStart, orderedEnd) + 1
        val clampedStart = if (span > 92L) orderedEnd.minusDays(91L) else orderedStart
        val startStr = clampedStart.toString()
        val endStr = orderedEnd.toString()
        _state.update { it.copy(range = LiveRange.CUSTOM, customFrom = startStr, customTo = endStr) }
        load()
    }

    fun selectBrand(b: String?) {
        if (b == _state.value.brand) return
        drillJob?.cancel()
        _state.update {
            it.copy(
                brand = b,
                drillCampaign = null,
                drillAdset = null,
                drillAdsets = null,
                drillAds = null,
                drillBusy = false,
                drillError = null
            )
        }
        load()
        loadTargets()
    }

    fun selectTargetsMode(mode: TargetsMode) {
        _state.update { it.copy(targetsMode = mode) }
    }

    fun selectTargetsCutoffDay(dayIso: String?) {
        if (dayIso == _state.value.targetsCutoffDay) return
        _state.update { it.copy(targetsCutoffDay = dayIso) }
        loadTargets()
    }

    fun loadTargets(silent: Boolean = false) {
        val token = store.token ?: return
        val ws = _state.value.workspace ?: return
        if (silent && _state.value.targetsBusy) return
        targetsJob?.cancel()
        _state.update { it.copy(targetsBusy = true, targetsError = if (silent) it.targetsError else null) }
        targetsJob = viewModelScope.launch {
            try {
                val s = _state.value
                val rep = api.targetReport(token, ws.id, s.targetsCutoffDay, s.brand)
                _state.update {
                    it.copy(
                        targetsBusy = false,
                        targetsError = null,
                        targetReport = rep,
                        targetsLoadedAtMs = System.currentTimeMillis()
                    )
                }
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                val apiEx = e as? LiveApiException
                if (apiEx?.status == 401) {
                    handle(apiEx)
                } else {
                    _state.update {
                        it.copy(
                            targetsBusy = false,
                            targetsError = apiEx?.message ?: "Couldn't load targets report right now."
                        )
                    }
                }
            }
        }
    }

    fun openCampaignDrill(campaign: String) {
        val cleanName = campaign.trim()
        if (cleanName.isBlank()) return
        _state.update {
            it.copy(
                drillCampaign = cleanName,
                drillAdset = null,
                drillAdsets = null,
                drillAds = null,
                drillError = null
            )
        }
        loadDrill(campaign = cleanName, adset = null)
    }

    fun openAdsetDrill(adset: String) {
        val camp = _state.value.drillCampaign ?: return
        _state.update {
            it.copy(
                drillAdset = adset,
                drillAds = null,
                drillError = null
            )
        }
        loadDrill(campaign = camp, adset = adset)
    }

    fun backFromDrill() {
        drillJob?.cancel()
        val s = _state.value
        if (s.drillAdset != null) {
            _state.update { it.copy(drillAdset = null, drillAds = null, drillBusy = false, drillError = null) }
        } else {
            _state.update { it.copy(drillCampaign = null, drillAdsets = null, drillAds = null, drillBusy = false, drillError = null) }
        }
    }

    fun closeDrill() {
        drillJob?.cancel()
        _state.update {
            it.copy(
                drillCampaign = null,
                drillAdset = null,
                drillAdsets = null,
                drillAds = null,
                drillBusy = false,
                drillError = null
            )
        }
    }

    fun retryDrill() {
        val s = _state.value
        val camp = s.drillCampaign ?: return
        loadDrill(campaign = camp, adset = s.drillAdset)
    }

    private fun loadDrill(campaign: String, adset: String?) {
        val token = store.token ?: return
        val ws = _state.value.workspace ?: return
        val d = _state.value.data
        val from = d?.from?.takeIf { it.isNotBlank() } ?: return
        val to = d.to.takeIf { it.isNotBlank() } ?: return
        val activeBrand = _state.value.brand
        drillJob?.cancel()
        _state.update { it.copy(drillBusy = true, drillError = null) }
        drillJob = viewModelScope.launch {
            try {
                val res = api.campaignDrill(
                    token = token,
                    workspaceId = ws.id,
                    from = from,
                    to = to,
                    campaign = campaign,
                    adset = adset,
                    brand = activeBrand
                )
                _state.update {
                    if (adset == null) it.copy(drillBusy = false, drillAdsets = res, drillError = null)
                    else it.copy(drillBusy = false, drillAds = res, drillError = null)
                }
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                val apiEx = e as? LiveApiException
                if (apiEx?.status == 401) {
                    handle(apiEx)
                } else {
                    _state.update {
                        it.copy(
                            drillBusy = false,
                            drillError = apiEx?.message ?: "Couldn't load ${if (adset == null) "ad set" else "ad"} breakdown."
                        )
                    }
                }
            }
        }
    }

    fun refresh() {
        load()
        loadTargets()
        val s = _state.value
        if (s.drillCampaign != null) loadDrill(s.drillCampaign, s.drillAdset)
    }

    /** Checks the web app server for a newer APK release; when triggered from Check update, downloads and installs it automatically. */
    fun checkForUpdate(autoDownloadAndInstall: Boolean = true) {
        if (_state.value.checkingUpdate || _state.value.downloadingUpdate) return
        _state.update { it.copy(checkingUpdate = true, updateMessage = null, needsInstallPermission = false) }
        viewModelScope.launch {
            try {
                val rel = api.appRelease()
                val hasNewer = rel.versionCode > BuildConfig.VERSION_CODE && rel.apkAvailable && !rel.downloadUrl.isNullOrBlank()
                if (hasNewer && autoDownloadAndInstall) {
                    _state.update {
                        it.copy(
                            checkingUpdate = false,
                            latestRelease = rel,
                            updateAvailable = true,
                            updateMessage = "Found v${rel.versionName}. Downloading update…"
                        )
                    }
                    downloadAndInstallUpdate(rel)
                    return@launch
                }
                val msg = when {
                    hasNewer -> "New version v${rel.versionName} (build ${rel.versionCode}) is ready to download."
                    rel.versionCode > BuildConfig.VERSION_CODE -> "Version v${rel.versionName} is listed on the server, but no APK download link is published yet."
                    else -> "You're up to date on v${BuildConfig.VERSION_NAME} (build ${BuildConfig.VERSION_CODE})."
                }
                _state.update {
                    it.copy(
                        checkingUpdate = false,
                        latestRelease = rel,
                        updateAvailable = hasNewer,
                        updateMessage = msg
                    )
                }
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                _state.update {
                    it.copy(
                        checkingUpdate = false,
                        updateMessage = (e as? LiveApiException)?.message ?: "Couldn't check for updates right now."
                    )
                }
            }
        }
    }

    fun installOrDownloadUpdate() {
        val s = _state.value
        if (s.downloadingUpdate) return
        val existingPath = s.downloadedApkPath
        if (!existingPath.isNullOrBlank()) {
            val file = File(existingPath)
            if (file.exists() && file.length() > 0L) {
                launchOrRequestInstall(file, s.latestRelease?.versionName)
                return
            }
        }
        val rel = s.latestRelease ?: return
        if (rel.apkAvailable && !rel.downloadUrl.isNullOrBlank()) {
            downloadAndInstallUpdate(rel)
        }
    }

    fun cancelUpdateDownload() {
        updateJob?.cancel()
        updateJob = null
        pendingInstallAfterPermission = false
        AppUpdateInstaller.clearCachedApk(getApplication())
        _state.update {
            it.copy(
                downloadingUpdate = false,
                downloadProgress = null,
                downloadedBytes = 0L,
                totalDownloadBytes = null,
                downloadedApkPath = null,
                needsInstallPermission = false,
                updateMessage = "Update download cancelled."
            )
        }
    }

    fun onResumeFromInstallPermission() {
        if (!pendingInstallAfterPermission) return
        val path = _state.value.downloadedApkPath ?: return
        val file = File(path)
        if (!file.exists() || file.length() <= 0L) return
        if (AppUpdateInstaller.canInstallPackages(getApplication())) {
            pendingInstallAfterPermission = false
            launchOrRequestInstall(file, _state.value.latestRelease?.versionName)
        }
    }

    private fun downloadAndInstallUpdate(rel: AppReleaseInfo) {
        val url = rel.downloadUrl ?: return
        val app = getApplication<Application>()
        updateJob?.cancel()
        _state.update {
            it.copy(
                downloadingUpdate = true,
                downloadProgress = if (rel.fileSizeBytes != null && rel.fileSizeBytes > 0L) 0f else null,
                downloadedBytes = 0L,
                totalDownloadBytes = rel.fileSizeBytes,
                downloadedApkPath = null,
                needsInstallPermission = false,
                updateMessage = "Downloading v${rel.versionName}…"
            )
        }
        updateJob = viewModelScope.launch {
            try {
                val apk = AppUpdateInstaller.downloadApk(
                    context = app,
                    downloadUrl = url,
                    expectedSizeBytes = rel.fileSizeBytes
                ) { downloaded, total ->
                    val pct = if (total != null && total > 0L) (downloaded.toFloat() / total.toFloat()).coerceIn(0f, 1f) else null
                    _state.update {
                        it.copy(
                            downloadedBytes = downloaded,
                            totalDownloadBytes = total,
                            downloadProgress = pct
                        )
                    }
                }
                _state.update {
                    it.copy(
                        downloadingUpdate = false,
                        downloadProgress = 1f,
                        downloadedApkPath = apk.absolutePath
                    )
                }
                launchOrRequestInstall(apk, rel.versionName)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        downloadingUpdate = false,
                        downloadProgress = null,
                        downloadedBytes = 0L,
                        totalDownloadBytes = null,
                        updateMessage = (e as? LiveApiException)?.message ?: "Couldn't download the update. Try again."
                    )
                }
            }
        }
    }

    private fun launchOrRequestInstall(apkFile: File, versionName: String?) {
        val app = getApplication<Application>()
        val verLabel = versionName?.takeIf { it.isNotBlank() }?.let { " v$it" }.orEmpty()
        if (!AppUpdateInstaller.canInstallPackages(app)) {
            pendingInstallAfterPermission = true
            val opened = if (_state.value.needsInstallPermission) {
                AppUpdateInstaller.openInstallPermissionSettings(app)
            } else {
                true
            }
            _state.update {
                it.copy(
                    needsInstallPermission = true,
                    updateMessage = if (opened && it.needsInstallPermission) {
                        "Enable \"Allow from this source\" for Qlarity, then return to finish installing$verLabel."
                    } else {
                        "Update$verLabel downloaded. Tap \"Allow & install\" to permit Qlarity to install updates."
                    }
                )
            }
            return
        }
        pendingInstallAfterPermission = false
        val launched = AppUpdateInstaller.launchInstaller(app, apkFile)
        _state.update {
            if (launched.isSuccess) {
                it.copy(
                    needsInstallPermission = false,
                    updateMessage = "Update$verLabel downloaded. Confirm the Android installer prompt to finish."
                )
            } else {
                it.copy(
                    needsInstallPermission = false,
                    updateMessage = "Couldn't open the Android installer. Tap Install update or Open in browser."
                )
            }
        }
    }

    /** Re-syncs workspaces, live metrics, and server feature flags with the web app, then checks for app updates. */
    fun syncAndCheckUpdate() {
        val token = store.token
        if (token != null) {
            _state.update { it.copy(busy = true, error = null) }
            viewModelScope.launch {
                try {
                    val list = api.workspaces(token)
                    val currentId = _state.value.workspace?.id ?: store.workspaceId
                    val active = list.firstOrNull { it.id == currentId } ?: list.singleOrNull()
                    _state.update {
                        it.copy(
                            workspaces = list,
                            workspace = active,
                            phase = if (active != null) LivePhase.READY else LivePhase.PICK_WORKSPACE,
                            busy = false
                        )
                    }
                    if (active != null) {
                        load()
                        loadTargets()
                    }
                } catch (e: Exception) {
                    if (e is CancellationException) throw e
                    handle(e as? LiveApiException ?: LiveApiException("Couldn't sync with Qlarity. Try again."))
                }
            }
        }
        checkForUpdate(autoDownloadAndInstall = false)
    }

    fun dismissError() = _state.update { it.copy(error = null) }

    fun signOut() {
        loadJob?.cancel()
        targetsJob?.cancel()
        drillJob?.cancel()
        updateJob?.cancel()
        pendingInstallAfterPermission = false
        store.clear()
        _state.value = LiveUiState(email = store.email)
    }

    private fun load() {
        val token = store.token ?: return signOut()
        val ws = _state.value.workspace ?: return
        loadJob?.cancel()
        _state.update { it.copy(busy = true, error = null) }
        loadJob = viewModelScope.launch {
            try {
                val s = _state.value
                val d = if (s.range == LiveRange.CUSTOM && s.customFrom != null && s.customTo != null) {
                    api.dashboard(token, ws.id, 0, s.brand, from = s.customFrom, to = s.customTo)
                } else {
                    api.dashboard(token, ws.id, s.range.days, s.brand)
                }
                _state.update { it.copy(busy = false, data = d, loadedAtMs = System.currentTimeMillis()) }
                val activeDrillCamp = _state.value.drillCampaign
                val activeDrillAdset = _state.value.drillAdset
                if (activeDrillCamp != null) {
                    val prevFrom = if (activeDrillAdset == null) _state.value.drillAdsets?.from else _state.value.drillAds?.from
                    val prevTo = if (activeDrillAdset == null) _state.value.drillAdsets?.to else _state.value.drillAds?.to
                    if (prevFrom != d.from || prevTo != d.to) {
                        loadDrill(activeDrillCamp, activeDrillAdset)
                    }
                }
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                handle(e as? LiveApiException ?: LiveApiException("Couldn't read Qlarity's answer. Try again."))
            }
        }
    }

    private fun handle(e: LiveApiException) {
        if (e.status == 401) {
            store.clear()
            _state.value = LiveUiState(email = store.email, error = "Your session ended. Sign in again.")
            return
        }
        if (e.status == 403 && _state.value.phase == LivePhase.READY) {
            store.saveWorkspace(null)
            _state.update { it.copy(busy = false, phase = LivePhase.PICK_WORKSPACE, workspace = null, data = null, error = e.message) }
            return
        }
        _state.update { it.copy(busy = false, error = e.message ?: "Something went wrong. Try again.") }
    }
}
