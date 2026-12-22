package com.example.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import com.example.data.model.AdRowEntity
import com.example.data.model.AlertIssueEntity
import com.example.data.model.BrandEntity
import com.example.data.model.ChatMessageEntity
import com.example.data.model.CrmLeadEntity
import com.example.data.model.GuardrailActionEntity
import com.example.data.model.StatusConfigEntity
import com.example.data.model.WorkspaceEntity

@Database(
    entities = [
        WorkspaceEntity::class,
        BrandEntity::class,
        AdRowEntity::class,
        CrmLeadEntity::class,
        StatusConfigEntity::class,
        AlertIssueEntity::class,
        GuardrailActionEntity::class,
        ChatMessageEntity::class
    ],
    version = 2,
    exportSchema = false
)
abstract class QlarityDatabase : RoomDatabase() {
    abstract fun dao(): QlarityDao

    companion object {
        @Volatile
        private var INSTANCE: QlarityDatabase? = null

        fun getInstance(context: Context): QlarityDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    QlarityDatabase::class.java,
                    "qlarity_analytics.db"
                )
                    .fallbackToDestructiveMigration(dropAllTables = true)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
