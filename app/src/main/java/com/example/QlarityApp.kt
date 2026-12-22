package com.example

import android.app.Application
import com.example.data.local.QlarityDatabase
import com.example.data.repository.AiRepository
import com.example.data.repository.FirebaseAiRepository
import com.example.data.repository.QlarityRepository

class QlarityApp : Application() {
    val database: QlarityDatabase by lazy { QlarityDatabase.getInstance(this) }
    val repository: QlarityRepository by lazy { QlarityRepository(database.dao()) }
    val aiRepository: AiRepository by lazy { FirebaseAiRepository() }
}
