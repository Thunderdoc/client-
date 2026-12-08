package com.vaidyaforce.data.local

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "call_reports")
data class CallReportEntity(
    @PrimaryKey val id: String,
    val mrId: String,
    val mrName: String,
    val teamId: String,
    val region: String,
    val providerId: String,
    val providerName: String,
    val providerKind: String,
    val visitDateTime: String,
    val visitYear: Int,
    val productsJson: String,
    val samplesJson: String,
    val notes: String,
    val status: String, // DRAFT, SUBMITTED, EDIT_REQUESTED, EDIT_APPROVED
    val locked: Boolean,
    val editReason: String?,
    val editApprovedBy: String?,
    val isActive: Boolean,
    val syncPending: Boolean,
    val createdAt: String,
    val updatedAt: String
)

@Entity(tableName = "day_logs")
data class DayLogEntity(
    @PrimaryKey val id: String,
    val userId: String,
    val teamId: String,
    val dateKey: String,
    val startTime: String,
    val startLat: Double,
    val startLng: Double,
    val endTime: String?,
    val endLat: Double?,
    val endLng: Double?,
    val status: String,
    val syncPending: Boolean
)

@Dao
interface FieldForceDao {
    @Query("SELECT * FROM call_reports WHERE teamId = :teamId AND isActive = 1 ORDER BY visitDateTime DESC")
    fun observeTeamReports(teamId: String): Flow<List<CallReportEntity>>

    @Query("SELECT * FROM call_reports WHERE syncPending = 1")
    suspend fun getPendingSyncReports(): List<CallReportEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertReport(report: CallReportEntity)

    @Query("UPDATE call_reports SET syncPending = 0 WHERE id = :reportId")
    suspend fun markReportSynced(reportId: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDayLog(log: DayLogEntity)

    @Query("SELECT * FROM day_logs WHERE syncPending = 1")
    suspend fun getPendingSyncDayLogs(): List<DayLogEntity>
}

@Database(entities = [CallReportEntity::class, DayLogEntity::class], version = 1)
abstract class AppDatabase : RoomDatabase() {
    abstract fun fieldForceDao(): FieldForceDao
}
