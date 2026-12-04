import sqlite3
import json
import logging
from pathlib import Path
from typing import List, Dict, Any, Optional
from backend.app.config import settings

logger = logging.getLogger("earthwatch.db")

def get_db_connection() -> sqlite3.Connection:
    db_path = Path(settings.DATABASE_PATH)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Unified hazards table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS hazards (
        event_id TEXT PRIMARY KEY,
        hazard_type TEXT NOT NULL,
        title TEXT NOT NULL,
        lat REAL NOT NULL,
        lon REAL NOT NULL,
        severity_score REAL NOT NULL,
        severity_level TEXT NOT NULL,
        magnitude_or_value REAL NOT NULL,
        unit TEXT NOT NULL,
        timestamp_utc TEXT NOT NULL,
        source TEXT NOT NULL,
        raw_url TEXT NOT NULL,
        region TEXT DEFAULT 'Global',
        metadata_json TEXT DEFAULT '{}',
        created_at TEXT NOT NULL
    );
    """)
    
    # Indexes for fast spatial, temporal, and filter queries
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_hazards_timestamp ON hazards(timestamp_utc DESC);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_hazards_type ON hazards(hazard_type);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_hazards_severity ON hazards(severity_score);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_hazards_level ON hazards(severity_level);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_hazards_region ON hazards(region);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_hazards_source ON hazards(source);")
    
    # Data quality and health logging table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS data_quality_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL,
        timestamp_utc TEXT NOT NULL,
        status TEXT NOT NULL,
        records_ingested INTEGER DEFAULT 0,
        duplicates_removed INTEGER DEFAULT 0,
        nulls_handled INTEGER DEFAULT 0,
        latency_ms REAL DEFAULT 0.0,
        error_message TEXT
    );
    """)

    # V3 API response cache table (persists across restarts, tracks TTL & staleness)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS api_cache (
        cache_key TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        fetched_at_utc TEXT NOT NULL,
        expires_at_utc TEXT NOT NULL,
        data_type TEXT NOT NULL,
        metadata_json TEXT DEFAULT '{}'
    );
    """)

    # V3 Geographic boundary cache (geoBoundaries ADM0/ADM1/ADM2)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS geo_boundary_cache (
        boundary_key TEXT PRIMARY KEY,
        iso3 TEXT NOT NULL,
        admin_level TEXT NOT NULL,
        source_name TEXT NOT NULL,
        available INTEGER NOT NULL DEFAULT 1,
        geojson_text TEXT,
        metadata_json TEXT DEFAULT '{}',
        fetched_at_utc TEXT NOT NULL
    );
    """)

    # V3 Configurable Alert Rules
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS alert_rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        hazard_type TEXT NOT NULL,
        metric TEXT NOT NULL,
        operator TEXT NOT NULL DEFAULT '>=',
        threshold REAL NOT NULL,
        region TEXT DEFAULT 'All',
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
    );
    """)

    # V3 Report Audit History
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS report_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        report_type TEXT NOT NULL,
        scope_label TEXT NOT NULL,
        format TEXT NOT NULL,
        generated_at_utc TEXT NOT NULL,
        record_count INTEGER DEFAULT 0
    );
    """)

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_api_cache_provider ON api_cache(provider);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_dq_logs_ts ON data_quality_logs(timestamp_utc DESC);")
    
    conn.commit()
    conn.close()
    logger.info("Database initialized successfully at %s", settings.DATABASE_PATH)

def upsert_hazards(events: List[Dict[str, Any]]) -> int:
    if not events:
        return 0
    from datetime import datetime, timezone
    now_utc_str = datetime.now(timezone.utc).isoformat()
    # Ensure all required parameters exist and metadata_json is stringified
    for ev in events:
        if isinstance(ev.get("metadata_json"), dict):
            ev["metadata_json"] = json.dumps(ev["metadata_json"])
        elif not ev.get("metadata_json"):
            ev["metadata_json"] = "{}"
        if not ev.get("created_at"):
            ev["created_at"] = now_utc_str
        if not ev.get("region"):
            ev["region"] = "Global"
    conn = get_db_connection()
    cursor = conn.cursor()
    inserted_or_updated = 0
    try:
        cursor.executemany("""
        INSERT INTO hazards (
            event_id, hazard_type, title, lat, lon, severity_score, severity_level,
            magnitude_or_value, unit, timestamp_utc, source, raw_url, region,
            metadata_json, created_at
        ) VALUES (
            :event_id, :hazard_type, :title, :lat, :lon, :severity_score, :severity_level,
            :magnitude_or_value, :unit, :timestamp_utc, :source, :raw_url, :region,
            :metadata_json, :created_at
        )
        ON CONFLICT(event_id) DO UPDATE SET
            title=excluded.title,
            lat=excluded.lat,
            lon=excluded.lon,
            severity_score=excluded.severity_score,
            severity_level=excluded.severity_level,
            magnitude_or_value=excluded.magnitude_or_value,
            unit=excluded.unit,
            timestamp_utc=excluded.timestamp_utc,
            raw_url=excluded.raw_url,
            region=excluded.region,
            metadata_json=excluded.metadata_json,
            created_at=excluded.created_at;
        """, events)
        conn.commit()
        inserted_or_updated = cursor.rowcount
    except Exception as e:
        logger.error("Error upserting hazards: %s", e)
        conn.rollback()
    finally:
        conn.close()
    return inserted_or_updated

def log_data_quality(source: str, status: str, ingested: int, dups: int, nulls: int, latency_ms: float, error_msg: Optional[str] = None):
    conn = get_db_connection()
    cursor = conn.cursor()
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc).isoformat()
    try:
        cursor.execute("""
        INSERT INTO data_quality_logs (
            source, timestamp_utc, status, records_ingested, duplicates_removed,
            nulls_handled, latency_ms, error_message
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (source, now, status, ingested, dups, nulls, latency_ms, error_msg))
        conn.commit()
    except Exception as e:
        logger.error("Failed to write data quality log: %s", e)
    finally:
        conn.close()
