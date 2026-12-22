package com.example.data.repository

import com.example.data.local.QlarityDao
import com.example.data.local.QlaritySeedData
import com.example.data.model.AdRowEntity
import com.example.data.model.AlertIssueEntity
import com.example.data.model.BrandEntity
import com.example.data.model.ChatMessageEntity
import com.example.data.model.CrmLeadEntity
import com.example.data.model.GuardrailActionEntity
import com.example.data.model.StatusConfigEntity
import com.example.data.model.WorkspaceEntity
import kotlinx.coroutines.flow.Flow

class QlarityRepository(private val dao: QlarityDao) {
    val workspace: Flow<WorkspaceEntity?> = dao.observeWorkspace()
    val brands: Flow<List<BrandEntity>> = dao.observeBrands()
    val adRows: Flow<List<AdRowEntity>> = dao.observeAllAdRows()
    val leads: Flow<List<CrmLeadEntity>> = dao.observeAllLeads()
    val statusConfigs: Flow<List<StatusConfigEntity>> = dao.observeStatusConfigs()
    val alerts: Flow<List<AlertIssueEntity>> = dao.observeAlerts()
    val guardrails: Flow<List<GuardrailActionEntity>> = dao.observeGuardrails()
    val chatMessages: Flow<List<ChatMessageEntity>> = dao.observeChatMessages()

    suspend fun ensureSeeded() {
        if (dao.adRowCount() == 0) {
            seedAll()
        }
    }

    suspend fun resetSampleData() {
        dao.clearAdRows()
        dao.clearLeads()
        dao.clearBrands()
        dao.clearStatusConfigs()
        dao.clearAlerts()
        dao.clearGuardrails()
        dao.clearChatMessages()
        dao.clearWorkspaces()
        seedAll()
    }

    private suspend fun seedAll() {
        dao.upsertWorkspace(QlaritySeedData.workspace)
        dao.insertBrands(QlaritySeedData.brands)
        dao.insertStatusConfigs(QlaritySeedData.statusConfigs)
        dao.insertAdRows(QlaritySeedData.adRows)
        dao.insertLeads(QlaritySeedData.crmLeads)
        dao.insertAlerts(QlaritySeedData.alerts)
        dao.insertGuardrails(QlaritySeedData.guardrails)
        QlaritySeedData.initialMessages.forEach { dao.insertChatMessage(it) }
    }

    suspend fun saveWorkspace(workspace: WorkspaceEntity) = dao.upsertWorkspace(workspace)
    suspend fun saveBrand(brand: BrandEntity) = dao.upsertBrand(brand)
    suspend fun deleteBrand(id: Int) = dao.deleteBrand(id)
    suspend fun saveAdRow(row: AdRowEntity) = dao.upsertAdRow(row)
    suspend fun deleteAdRow(id: Int) = dao.deleteAdRow(id)
    suspend fun saveLead(lead: CrmLeadEntity) = dao.upsertLead(lead)
    suspend fun deleteLead(leadId: String) = dao.deleteLead(leadId)
    suspend fun updateStatusConfig(item: StatusConfigEntity) = dao.updateStatusConfig(item)
    suspend fun updateAlert(alert: AlertIssueEntity) = dao.updateAlert(alert)
    suspend fun updateGuardrail(item: GuardrailActionEntity) = dao.updateGuardrail(item)
    suspend fun insertChatMessage(msg: ChatMessageEntity) = dao.insertChatMessage(msg)
    suspend fun clearChat() {
        dao.clearChatMessages()
        QlaritySeedData.initialMessages.forEach { dao.insertChatMessage(it) }
    }
}
