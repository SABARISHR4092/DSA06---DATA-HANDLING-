import json
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any, Tuple
from backend.app.database import get_db_connection

logger = logging.getLogger("earthwatch.cache")

CACHE_STATS = {
    "hits": 0,
    "misses": 0,
    "stale_serves": 0,
    "writes": 0,
}

def get_cached(cache_key: str, allow_stale: bool = True) -> Optional[Dict[str, Any]]:
    """
    Retrieves a cached API payload from SQLite.
    Returns dict with keys: payload, fetched_at_utc, expires_at_utc, is_stale, age_seconds, provider, data_type, metadata
    """
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT provider, payload_json, fetched_at_utc, expires_at_utc, data_type, metadata_json FROM api_cache WHERE cache_key = ? LIMIT 1;",
            (cache_key,),
        )
        row = cur.fetchone()
        if not row:
            CACHE_STATS["misses"] += 1
            return None

        now = datetime.now(timezone.utc)
        fetched_dt = datetime.fromisoformat(row["fetched_at_utc"])
        expires_dt = datetime.fromisoformat(row["expires_at_utc"])
        is_stale = now > expires_dt
        age_seconds = max(0, int((now - fetched_dt).total_seconds()))

        if is_stale and not allow_stale:
            CACHE_STATS["misses"] += 1
            return None

        if is_stale:
            CACHE_STATS["stale_serves"] += 1
        else:
            CACHE_STATS["hits"] += 1

        return {
            "provider": row["provider"],
            "payload": json.loads(row["payload_json"]),
            "fetched_at_utc": row["fetched_at_utc"],
            "expires_at_utc": row["expires_at_utc"],
            "is_stale": is_stale,
            "age_seconds": age_seconds,
            "data_type": row["data_type"],
            "metadata": json.loads(row["metadata_json"] or "{}"),
        }
    except Exception as e:
        logger.debug("Cache read error for %s: %s", cache_key, e)
        return None
    finally:
        conn.close()


def set_cached(
    cache_key: str,
    provider: str,
    payload: Any,
    ttl_seconds: int = 900,
    data_type: str = "model_derived",
    metadata: Optional[Dict[str, Any]] = None,
) -> None:
    """Stores an API payload in SQLite cache with UTC timestamps."""
    now = datetime.now(timezone.utc)
    expires = now + timedelta(seconds=ttl_seconds)
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO api_cache (cache_key, provider, payload_json, fetched_at_utc, expires_at_utc, data_type, metadata_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(cache_key) DO UPDATE SET
                provider=excluded.provider,
                payload_json=excluded.payload_json,
                fetched_at_utc=excluded.fetched_at_utc,
                expires_at_utc=excluded.expires_at_utc,
                data_type=excluded.data_type,
                metadata_json=excluded.metadata_json;
            """,
            (
                cache_key,
                provider,
                json.dumps(payload),
                now.isoformat(),
                expires.isoformat(),
                data_type,
                json.dumps(metadata or {}),
            ),
        )
        conn.commit()
        CACHE_STATS["writes"] += 1
    except Exception as e:
        logger.warning("Cache write error for %s: %s", cache_key, e)
    finally:
        conn.close()


def clear_api_cache(prefix: Optional[str] = None) -> int:
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        if prefix:
            cur.execute("DELETE FROM api_cache WHERE cache_key LIKE ?;", (f"{prefix}%",))
        else:
            cur.execute("DELETE FROM api_cache;")
        deleted = cur.rowcount
        conn.commit()
        return deleted
    finally:
        conn.close()


def get_cache_stats() -> Dict[str, Any]:
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT COUNT(*), COUNT(DISTINCT provider) FROM api_cache;")
        row = cur.fetchone()
        return {
            **CACHE_STATS,
            "entries_count": row[0] if row else 0,
            "providers_cached": row[1] if row else 0,
        }
    finally:
        conn.close()
