package com.example.data.model

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "workspaces")
data class WorkspaceEntity(
    @PrimaryKey val id: Int = 1,
    val name: String,
    val currencyCode: String,
    val currencySymbol: String,
    val tzLabel: String,
    val crmName: String,
    val planName: String,
    val workStartHour: Int,
    val workEndHour: Int,
    val slaMinutes: Int,
    val darkMode: Boolean = false
)

@Entity(tableName = "brands")
data class BrandEntity(
    @PrimaryKey(autoGenerate = true) val id: Int = 0,
    val name: String,
    val dealValue: Double?,
    val targetCpl: Double?,
    val keywordRule: String,
    val isListed: Boolean = true
)

@Entity(tableName = "ad_rows")
data class AdRowEntity(
    @PrimaryKey(autoGenerate = true) val id: Int = 0,
    val channel: String, // "Meta Ads" or "Google Ads"
    val accountName: String,
    val campaign: String,
    val adset: String,
    val ad: String,
    val monthKey: String, // "2026-06" .. "2026-11"
    val day: String, // "YYYY-MM-DD"
    val spend: Double,
    val results: Double,
    val resultIndicator: String,
    val purchases: Double = 0.0,
    val purchaseValue: Double = 0.0,
    val impressions: Long,
    val clicks: Long,
    val brand: String,
    val isExcluded: Boolean = false
)

@Entity(tableName = "crm_leads")
data class CrmLeadEntity(
    @PrimaryKey val leadId: String,
    val leadName: String,
    val createdOn: String, // "YYYY-MM-DD"
    val monthKey: String,  // "2026-11"
    val leadSource: String,
    val channel: String,
    val campaign: String,
    val status: String,
    val brand: String,
    val owner: String,
    val manager: String,
    val firstCallMinutes: Double?,
    val isRepeat: Boolean = false,
    val touchesCsv: String // e.g. "ChatGPT|Meta Ads"
)

@Entity(tableName = "status_configs")
data class StatusConfigEntity(
    @PrimaryKey val statusName: String,
    val kind: String, // "qualified", "junk", "followup", "unreachable", "uninterested"
    val countsAsSale: Boolean = false
)

@Entity(tableName = "alert_issues")
data class AlertIssueEntity(
    @PrimaryKey val key: String,
    val kind: String,
    val severity: String, // "critical", "high", "medium"
    val status: String,   // "open", "acknowledged", "resolved"
    val brand: String,
    val account: String,
    val campaign: String,
    val title: String,
    val detail: String,
    val detectedAt: String,
    val note: String = ""
)

@Entity(tableName = "guardrail_actions")
data class GuardrailActionEntity(
    @PrimaryKey val id: String,
    val title: String,
    val category: String,
    val severity: String, // "high", "medium", "low"
    val brand: String,
    val campaign: String,
    val impactNote: String,
    val isChecked: Boolean = false
)

@Entity(tableName = "chat_messages")
data class ChatMessageEntity(
    @PrimaryKey(autoGenerate = true) val id: Int = 0,
    val isUser: Boolean,
    val text: String,
    val lookedUp: String = "",
    val createdAt: Long = System.currentTimeMillis(),
    val isSample: Boolean = true
)
