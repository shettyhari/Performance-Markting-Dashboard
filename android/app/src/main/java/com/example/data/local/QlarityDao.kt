package com.example.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.example.data.model.AdRowEntity
import com.example.data.model.AlertIssueEntity
import com.example.data.model.BrandEntity
import com.example.data.model.ChatMessageEntity
import com.example.data.model.CrmLeadEntity
import com.example.data.model.GuardrailActionEntity
import com.example.data.model.StatusConfigEntity
import com.example.data.model.WorkspaceEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface QlarityDao {
    @Query("SELECT * FROM workspaces WHERE id = 1")
    fun observeWorkspace(): Flow<WorkspaceEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertWorkspace(workspace: WorkspaceEntity)

    @Query("SELECT * FROM brands ORDER BY name ASC")
    fun observeBrands(): Flow<List<BrandEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertBrands(brands: List<BrandEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertBrand(brand: BrandEntity)

    @Query("DELETE FROM brands WHERE id = :id")
    suspend fun deleteBrand(id: Int)

    @Query("SELECT * FROM ad_rows ORDER BY monthKey DESC, spend DESC")
    fun observeAllAdRows(): Flow<List<AdRowEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAdRows(rows: List<AdRowEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAdRow(row: AdRowEntity)

    @Query("DELETE FROM ad_rows WHERE id = :id")
    suspend fun deleteAdRow(id: Int)

    @Query("SELECT * FROM crm_leads ORDER BY createdOn DESC, leadId ASC")
    fun observeAllLeads(): Flow<List<CrmLeadEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLeads(leads: List<CrmLeadEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLead(lead: CrmLeadEntity)

    @Query("DELETE FROM crm_leads WHERE leadId = :leadId")
    suspend fun deleteLead(leadId: String)

    @Query("SELECT * FROM status_configs ORDER BY statusName ASC")
    fun observeStatusConfigs(): Flow<List<StatusConfigEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertStatusConfigs(items: List<StatusConfigEntity>)

    @Update
    suspend fun updateStatusConfig(item: StatusConfigEntity)

    @Query("SELECT * FROM alert_issues ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'acknowledged' THEN 1 ELSE 2 END, CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END")
    fun observeAlerts(): Flow<List<AlertIssueEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAlerts(alerts: List<AlertIssueEntity>)

    @Update
    suspend fun updateAlert(alert: AlertIssueEntity)

    @Query("SELECT * FROM guardrail_actions ORDER BY isChecked ASC, CASE severity WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END")
    fun observeGuardrails(): Flow<List<GuardrailActionEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertGuardrails(items: List<GuardrailActionEntity>)

    @Update
    suspend fun updateGuardrail(item: GuardrailActionEntity)

    @Query("SELECT * FROM chat_messages ORDER BY createdAt ASC, id ASC")
    fun observeChatMessages(): Flow<List<ChatMessageEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertChatMessage(msg: ChatMessageEntity)

    @Query("DELETE FROM chat_messages")
    suspend fun clearChatMessages()

    @Query("SELECT COUNT(*) FROM ad_rows")
    suspend fun adRowCount(): Int

    @Query("DELETE FROM workspaces")
    suspend fun clearWorkspaces()

    @Query("DELETE FROM brands")
    suspend fun clearBrands()

    @Query("DELETE FROM ad_rows")
    suspend fun clearAdRows()

    @Query("DELETE FROM crm_leads")
    suspend fun clearLeads()

    @Query("DELETE FROM status_configs")
    suspend fun clearStatusConfigs()

    @Query("DELETE FROM alert_issues")
    suspend fun clearAlerts()

    @Query("DELETE FROM guardrail_actions")
    suspend fun clearGuardrails()
}
