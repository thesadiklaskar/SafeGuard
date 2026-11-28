package com.safeguarddns

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

data class BlockedEvent(
    val domain: String,
    val category: String,
    val timestamp: Long
)

class BlockedEventsDbHelper private constructor(context: Context) :
    SQLiteOpenHelper(context.applicationContext, "safeguard-events.db", null, 1) {

    init {
        setWriteAheadLoggingEnabled(true)
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE blocked_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                domain TEXT NOT NULL,
                category TEXT NOT NULL,
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX idx_blocked_events_created_at ON blocked_events(created_at)")
        db.execSQL("CREATE INDEX idx_blocked_events_category ON blocked_events(category)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Schema changes are handled with explicit migrations before increasing the version.
    }

    fun recordBlocked(domain: String) {
        val normalized = domain.trim().trimEnd('.').lowercase().take(253)
        if (normalized.isBlank()) return
        val values = ContentValues().apply {
            put("domain", normalized)
            put("category", categorize(normalized))
            put("created_at", System.currentTimeMillis())
        }
        writableDatabase.insert("blocked_events", null, values)
        writableDatabase.execSQL(
            "DELETE FROM blocked_events WHERE created_at < ?",
            arrayOf(System.currentTimeMillis() - RETENTION_MS)
        )
    }

    fun readSince(sinceMillis: Long): List<BlockedEvent> {
        val result = ArrayList<BlockedEvent>()
        readableDatabase.query(
            "blocked_events",
            arrayOf("domain", "category", "created_at"),
            "created_at >= ?",
            arrayOf(sinceMillis.toString()),
            null,
            null,
            "created_at ASC"
        ).use { cursor ->
            while (cursor.moveToNext()) {
                result.add(
                    BlockedEvent(
                        domain = cursor.getString(0),
                        category = cursor.getString(1),
                        timestamp = cursor.getLong(2)
                    )
                )
            }
        }
        return result
    }

    private fun categorize(domain: String): String {
        val adult = listOf("porn", "pornhub", "xvideos", "xxx", "hentai", "adult", "nude", "sex", "xnxx", "onlyfans", "redtube", "youporn", "camgirl")
        val gambling = listOf("casino", "gambling", "betting", "bet365", "sportsbook", "poker", "1xbet", "sbobet", "parimatch", "draftkings", "fanduel")
        val restricted = listOf("ads", "adservice", "tracker", "tracking", "analytics", "doubleclick", "googlesyndication", "youtube", "googlevideo", "ytimg")
        return when {
            adult.any { domain.containsToken(it) } -> "adult"
            gambling.any { domain.containsToken(it) } -> "gambling"
            restricted.any { domain.containsToken(it) } -> "restricted"
            else -> "restricted"
        }
    }

    private fun String.containsToken(token: String): Boolean =
        this == token || contains(".$token.") || startsWith("$token.") ||
            endsWith(".$token") || contains("-$token.") || contains(".$token-")

    companion object {
        private const val RETENTION_MS = 90L * 24L * 60L * 60L * 1000L
        @Volatile private var instance: BlockedEventsDbHelper? = null

        fun get(context: Context): BlockedEventsDbHelper =
            instance ?: synchronized(this) {
                instance ?: BlockedEventsDbHelper(context).also { instance = it }
            }
    }
}
