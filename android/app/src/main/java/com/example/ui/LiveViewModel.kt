package com.example.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.BuildConfig
import com.example.data.remote.AppReleaseInfo
import com.example.data.remote.LiveApiException
import com.example.data.remote.LiveDashboard
import com.example.data.remote.LiveSessionStore
import com.example.data.remote.LiveWorkspace
import com.example.data.remote.QlarityLiveApi
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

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
    val checkingUpdate: Boolean = false,
    val latestRelease: AppReleaseInfo? = null,
    val updateAvailable: Boolean = false,
    val updateMessage: String? = null
)

class LiveViewModel(app: Application) : AndroidViewModel(app) {

    private val store = LiveSessionStore(app)
    private val api = QlarityLiveApi()
    private val _state = MutableStateFlow(LiveUiState(email = store.email))
    val state: StateFlow<LiveUiState> = _state.asStateFlow()
    private var loadJob: Job? = null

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
                if (last != null) load()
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
                if (only != null) load()
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                handle(e as? LiveApiException ?: LiveApiException("Couldn't read Qlarity's answer. Try again."))
            }
        }
    }

    fun pickWorkspace(ws: LiveWorkspace) {
        store.saveWorkspace(ws.id)
        _state.update { it.copy(workspace = ws, phase = LivePhase.READY, brand = null, data = null, error = null) }
        load()
    }

    fun changeWorkspace() {
        loadJob?.cancel()
        _state.update { it.copy(phase = LivePhase.PICK_WORKSPACE, busy = false, error = null) }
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
        _state.update { it.copy(brand = b) }
        load()
    }

    fun refresh() = load()

    /** Checks the web app server for a newer APK release and its published feature notes. */
    fun checkForUpdate() {
        if (_state.value.checkingUpdate) return
        _state.update { it.copy(checkingUpdate = true, updateMessage = null) }
        viewModelScope.launch {
            try {
                val rel = api.appRelease()
                val hasNewer = rel.versionCode > BuildConfig.VERSION_CODE && rel.apkAvailable && !rel.downloadUrl.isNullOrBlank()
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
                    if (active != null) load()
                } catch (e: Exception) {
                    if (e is CancellationException) throw e
                    handle(e as? LiveApiException ?: LiveApiException("Couldn't sync with Qlarity. Try again."))
                }
            }
        }
        checkForUpdate()
    }

    fun dismissError() = _state.update { it.copy(error = null) }

    fun signOut() {
        loadJob?.cancel()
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
