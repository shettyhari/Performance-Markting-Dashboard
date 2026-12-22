package com.example.ui

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.data.model.AdRowEntity
import com.example.data.model.AlertIssueEntity
import com.example.data.model.BrandEntity
import com.example.data.model.ChatMessageEntity
import com.example.data.model.CrmLeadEntity
import com.example.data.model.GuardrailActionEntity
import com.example.data.model.StatusConfigEntity
import com.example.data.model.WorkspaceEntity
import com.example.data.remote.LiveDashboard
import com.example.data.repository.AiRepository
import com.example.data.repository.QlarityRepository
import com.example.domain.AnalyticsEngine
import com.example.domain.AnalyticsSnapshot
import com.example.domain.AttributionModel
import com.example.domain.AttributionRow
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.YearMonth

data class QlarityUiState(
    val isLoading: Boolean = true,
    val workspace: WorkspaceEntity = QlarityRepository.defaultWorkspace,
    val brands: List<BrandEntity> = emptyList(),
    val adRows: List<AdRowEntity> = emptyList(),
    val leads: List<CrmLeadEntity> = emptyList(),
    val statusConfigs: List<StatusConfigEntity> = emptyList(),
    val alerts: List<AlertIssueEntity> = emptyList(),
    val guardrails: List<GuardrailActionEntity> = emptyList(),
    val chatMessages: List<ChatMessageEntity> = emptyList(),
    val selectedBrand: String? = null,
    val selectedAttributionModel: AttributionModel = AttributionModel.LAST,
    val pacingDeltaPct: Float = 20f,
    val snapshot: AnalyticsSnapshot? = null,
    val attributionRows: List<AttributionRow> = emptyList(),
    val isAiThinking: Boolean = false,
    val streamingText: String = "",
    val aiError: String? = null,
    val isLiveAiEnabled: Boolean = false,
    val userMessage: String? = null
)

private data class FilterState(
    val selectedBrand: String? = null,
    val attributionModel: AttributionModel = AttributionModel.LAST,
    val pacingDeltaPct: Float = 20f,
    val isAiThinking: Boolean = false,
    val streamingText: String = "",
    val aiError: String? = null,
    val userMessage: String? = null
)

private const val VM_TAG = "MainViewModel"

class MainViewModel(
    private val repository: QlarityRepository,
    private val aiRepository: AiRepository
) : ViewModel() {

    private val _filters = MutableStateFlow(FilterState())
    private val _ready = MutableStateFlow(true)
    private val activeMonth: String = YearMonth.now().toString()

    val uiState: StateFlow<QlarityUiState> = combine(
        repository.workspace,
        repository.brands,
        repository.adRows,
        repository.leads,
        repository.statusConfigs
    ) { ws, brands, adRows, leads, statuses ->
        Tuple5(ws ?: QlarityRepository.defaultWorkspace, brands, adRows, leads, statuses)
    }.combine(
        combine(
            repository.alerts,
            repository.guardrails,
            repository.chatMessages,
            _filters,
            _ready
        ) { alerts, guardrails, messages, filters, ready ->
            Tuple5(alerts, guardrails, messages, filters, ready)
        }
    ) { core, extra ->
        val ws = core.first
        val brands = core.second
        val adRows = core.third
        val leads = core.fourth
        val statuses = core.fifth
        val filters = extra.fourth

        val snapshot = AnalyticsEngine.computeSnapshot(
            workspace = ws,
            allBrands = brands,
            allAdRows = adRows,
            allLeads = leads,
            statusConfigs = statuses,
            activeMonth = activeMonth,
            selectedBrand = filters.selectedBrand
        )

        val attr = if (adRows.isNotEmpty() || leads.isNotEmpty()) {
            AnalyticsEngine.computeAttribution(
                leads = leads,
                adRows = adRows,
                statusConfigs = statuses,
                model = filters.attributionModel,
                activeMonth = activeMonth,
                selectedBrand = filters.selectedBrand
            )
        } else emptyList()

        QlarityUiState(
            isLoading = false,
            workspace = ws,
            brands = brands,
            adRows = adRows,
            leads = leads,
            statusConfigs = statuses,
            alerts = extra.first,
            guardrails = extra.second,
            chatMessages = extra.third,
            selectedBrand = filters.selectedBrand,
            selectedAttributionModel = filters.attributionModel,
            pacingDeltaPct = filters.pacingDeltaPct,
            snapshot = snapshot,
            attributionRows = attr,
            isAiThinking = filters.isAiThinking,
            streamingText = filters.streamingText,
            aiError = filters.aiError,
            isLiveAiEnabled = aiRepository.isLiveAiEnabled,
            userMessage = filters.userMessage
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5000),
        initialValue = QlarityUiState()
    )

    fun selectBrand(brand: String?) {
        _filters.value = _filters.value.copy(selectedBrand = brand)
    }

    fun selectAttributionModel(model: AttributionModel) {
        _filters.value = _filters.value.copy(attributionModel = model)
    }

    fun setPacingDelta(delta: Float) {
        _filters.value = _filters.value.copy(pacingDeltaPct = delta)
    }

    fun clearMessage() {
        _filters.value = _filters.value.copy(userMessage = null)
    }

    fun clearAiError() {
        _filters.value = _filters.value.copy(aiError = null)
    }

    private fun showMessage(msg: String) {
        _filters.value = _filters.value.copy(userMessage = msg)
    }

    fun toggleDarkMode() {
        viewModelScope.launch {
            val cur = uiState.value.workspace
            repository.saveWorkspace(cur.copy(darkMode = !cur.darkMode))
        }
    }

    fun saveWorkspaceSettings(name: String, crmName: String, currencyCode: String, currencySymbol: String, workStart: Int, workEnd: Int, slaMin: Int) {
        viewModelScope.launch {
            val cur = uiState.value.workspace
            repository.saveWorkspace(
                cur.copy(
                    name = name.trim().ifBlank { cur.name },
                    crmName = crmName.trim().ifBlank { cur.crmName },
                    currencyCode = currencyCode,
                    currencySymbol = currencySymbol,
                    workStartHour = workStart.coerceIn(0, 23),
                    workEndHour = workEnd.coerceIn(1, 24),
                    slaMinutes = slaMin.coerceIn(1, 240)
                )
            )
            showMessage("Workspace settings saved")
        }
    }

    fun saveBrand(brand: BrandEntity) {
        viewModelScope.launch {
            repository.saveBrand(brand)
            showMessage("Saved ${brand.name}")
        }
    }

    fun deleteBrand(id: Int) {
        viewModelScope.launch {
            repository.deleteBrand(id)
            showMessage("Brand removed")
        }
    }

    fun saveAdRow(row: AdRowEntity) {
        viewModelScope.launch {
            repository.saveAdRow(row)
            showMessage("Campaign row saved")
        }
    }

    fun toggleAdRowExcluded(row: AdRowEntity) {
        viewModelScope.launch {
            repository.saveAdRow(row.copy(isExcluded = !row.isExcluded))
            showMessage(if (!row.isExcluded) "Results excluded (spend kept)" else "Results included")
        }
    }

    fun deleteAdRow(id: Int) {
        viewModelScope.launch {
            repository.deleteAdRow(id)
            showMessage("Campaign row deleted")
        }
    }

    fun saveLead(lead: CrmLeadEntity) {
        viewModelScope.launch {
            repository.saveLead(lead)
            showMessage("Lead ${lead.leadName} saved")
        }
    }

    fun updateLeadStatus(lead: CrmLeadEntity, newStatus: String) {
        viewModelScope.launch {
            repository.saveLead(lead.copy(status = newStatus))
        }
    }

    fun deleteLead(leadId: String) {
        viewModelScope.launch {
            repository.deleteLead(leadId)
            showMessage("Lead deleted")
        }
    }

    fun toggleStatusSale(config: StatusConfigEntity) {
        viewModelScope.launch {
            repository.updateStatusConfig(config.copy(countsAsSale = !config.countsAsSale))
        }
    }

    fun cycleStatusKind(config: StatusConfigEntity) {
        viewModelScope.launch {
            val next = when (config.kind) {
                "qualified" -> "followup"
                "followup" -> "junk"
                "junk" -> "uninterested"
                else -> "qualified"
            }
            repository.updateStatusConfig(config.copy(kind = next, countsAsSale = if (next == "qualified") config.countsAsSale else false))
        }
    }

    fun updateAlertStatus(alert: AlertIssueEntity, status: String) {
        viewModelScope.launch {
            repository.updateAlert(alert.copy(status = status))
            showMessage("Alert marked $status")
        }
    }

    fun toggleGuardrail(item: GuardrailActionEntity) {
        viewModelScope.launch {
            repository.updateGuardrail(item.copy(isChecked = !item.isChecked))
        }
    }

    fun askQlarity(question: String, liveDashboard: LiveDashboard? = null) {
        val clean = question.trim()
        if (clean.isEmpty() || _filters.value.isAiThinking) return
        val snap = uiState.value.snapshot ?: return
        if (liveDashboard == null && uiState.value.adRows.isEmpty() && uiState.value.leads.isEmpty()) {
            _filters.value = _filters.value.copy(
                aiError = "Sign in on the Live tab (or add campaign data) so Ask Qlarity can analyze real metrics."
            )
            return
        }
        val priorHistory = uiState.value.chatMessages
        viewModelScope.launch {
            repository.insertChatMessage(ChatMessageEntity(isUser = true, text = clean, isSample = false))
            _filters.value = _filters.value.copy(isAiThinking = true, streamingText = "", aiError = null)
            try {
                val reply = aiRepository.ask(
                    question = clean,
                    snapshot = snap,
                    liveDashboard = liveDashboard,
                    history = priorHistory,
                    onChunk = { partial ->
                        _filters.value = _filters.value.copy(streamingText = partial)
                    }
                )
                repository.insertChatMessage(
                    ChatMessageEntity(
                        isUser = false,
                        text = reply.text,
                        lookedUp = reply.lookedUp,
                        isSample = false
                    )
                )
            } catch (e: TimeoutCancellationException) {
                Log.e(VM_TAG, "Ask Qlarity timed out", e)
                _filters.value = _filters.value.copy(aiError = "Request timed out. Please try again.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(VM_TAG, "Ask Qlarity failed", e)
                _filters.value = _filters.value.copy(
                    aiError = e.localizedMessage?.takeIf { it.isNotBlank() }
                        ?: "Unable to reach Gemini AI. Check connection and try again."
                )
            } finally {
                _filters.value = _filters.value.copy(isAiThinking = false, streamingText = "")
            }
        }
    }

    fun generateMorningDigest(liveDashboard: LiveDashboard? = null) {
        if (_filters.value.isAiThinking) return
        val snap = uiState.value.snapshot ?: return
        if (liveDashboard == null && uiState.value.adRows.isEmpty() && uiState.value.leads.isEmpty()) {
            _filters.value = _filters.value.copy(
                aiError = "Sign in on the Live tab (or add campaign data) to generate a real digest."
            )
            return
        }
        viewModelScope.launch {
            repository.insertChatMessage(ChatMessageEntity(isUser = true, text = "Generate morning digest", isSample = false))
            _filters.value = _filters.value.copy(isAiThinking = true, streamingText = "", aiError = null)
            try {
                val reply = aiRepository.generateMorningDigest(
                    snapshot = snap,
                    liveDashboard = liveDashboard,
                    onChunk = { partial ->
                        _filters.value = _filters.value.copy(streamingText = partial)
                    }
                )
                repository.insertChatMessage(
                    ChatMessageEntity(
                        isUser = false,
                        text = reply.text,
                        lookedUp = reply.lookedUp,
                        isSample = false
                    )
                )
            } catch (e: TimeoutCancellationException) {
                Log.e(VM_TAG, "Morning digest timed out", e)
                _filters.value = _filters.value.copy(aiError = "Morning digest timed out. Please try again.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(VM_TAG, "Morning digest failed", e)
                _filters.value = _filters.value.copy(
                    aiError = e.localizedMessage?.takeIf { it.isNotBlank() }
                        ?: "Unable to generate digest right now."
                )
            } finally {
                _filters.value = _filters.value.copy(isAiThinking = false, streamingText = "")
            }
        }
    }

    fun clearChat() {
        _filters.value = _filters.value.copy(aiError = null)
        viewModelScope.launch {
            repository.clearChat()
        }
    }

    fun clearLocalData() {
        viewModelScope.launch {
            repository.clearLocalData()
            _filters.value = FilterState()
            showMessage("Local data cleared")
        }
    }

    class Factory(
        private val repository: QlarityRepository,
        private val aiRepository: AiRepository
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return MainViewModel(repository, aiRepository) as T
        }
    }
}

private data class Tuple5<A, B, C, D, E>(
    val first: A,
    val second: B,
    val third: C,
    val fourth: D,
    val fifth: E
)
