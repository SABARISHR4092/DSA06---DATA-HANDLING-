import asyncio
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from backend.app.config import settings
from backend.app.database import upsert_hazards, log_data_quality
from backend.app.services.broadcaster import broadcaster
from backend.app.models import DataQualityRecord

from backend.app.ingestion.usgs import fetch_usgs_earthquakes
from backend.app.ingestion.firms import fetch_firms_wildfires
from backend.app.ingestion.eonet import fetch_eonet_events
from backend.app.ingestion.gdacs import fetch_gdacs_alerts
from backend.app.ingestion.open_meteo_weather import fetch_weather_and_monsoon
from backend.app.ingestion.open_meteo_flood import fetch_flood_discharge
from backend.app.ingestion.open_meteo_aq import fetch_air_quality

logger = logging.getLogger("earthwatch.scheduler")

# Real-time tracking of each source's health, records, and refresh countdown
SOURCE_STATUS: Dict[str, Dict[str, Any]] = {
    "USGS": {
        "source": "USGS Earthquakes",
        "last_refresh_utc": "-",
        "status": "pending",
        "records_ingested": 0,
        "duplicates_removed": 0,
        "nulls_handled": 0,
        "last_latency_ms": 0.0,
        "interval_seconds": settings.INTERVAL_USGS_SECONDS,
        "next_refresh_utc": datetime.now(timezone.utc).isoformat(),
        "error_message": None
    },
    "NASA_FIRMS": {
        "source": "NASA FIRMS Wildfires",
        "last_refresh_utc": "-",
        "status": "pending",
        "records_ingested": 0,
        "duplicates_removed": 0,
        "nulls_handled": 0,
        "last_latency_ms": 0.0,
        "interval_seconds": settings.INTERVAL_FIRMS_SECONDS,
        "next_refresh_utc": datetime.now(timezone.utc).isoformat(),
        "error_message": None
    },
    "NASA_EONET": {
        "source": "NASA EONET v3",
        "last_refresh_utc": "-",
        "status": "pending",
        "records_ingested": 0,
        "duplicates_removed": 0,
        "nulls_handled": 0,
        "last_latency_ms": 0.0,
        "interval_seconds": settings.INTERVAL_EONET_SECONDS,
        "next_refresh_utc": datetime.now(timezone.utc).isoformat(),
        "error_message": None
    },
    "GDACS": {
        "source": "GDACS Disaster Alerts",
        "last_refresh_utc": "-",
        "status": "pending",
        "records_ingested": 0,
        "duplicates_removed": 0,
        "nulls_handled": 0,
        "last_latency_ms": 0.0,
        "interval_seconds": settings.INTERVAL_GDACS_SECONDS,
        "next_refresh_utc": datetime.now(timezone.utc).isoformat(),
        "error_message": None
    },
    "OPEN_METEO_WEATHER": {
        "source": "Open-Meteo Weather & Monsoon",
        "last_refresh_utc": "-",
        "status": "pending",
        "records_ingested": 0,
        "duplicates_removed": 0,
        "nulls_handled": 0,
        "last_latency_ms": 0.0,
        "interval_seconds": settings.INTERVAL_METEO_WEATHER_SECONDS,
        "next_refresh_utc": datetime.now(timezone.utc).isoformat(),
        "error_message": None
    },
    "OPEN_METEO_FLOOD": {
        "source": "Open-Meteo River Flood",
        "last_refresh_utc": "-",
        "status": "pending",
        "records_ingested": 0,
        "duplicates_removed": 0,
        "nulls_handled": 0,
        "last_latency_ms": 0.0,
        "interval_seconds": settings.INTERVAL_METEO_FLOOD_SECONDS,
        "next_refresh_utc": datetime.now(timezone.utc).isoformat(),
        "error_message": None
    },
    "OPEN_METEO_AQ": {
        "source": "Open-Meteo Air Quality & Smoke",
        "last_refresh_utc": "-",
        "status": "pending",
        "records_ingested": 0,
        "duplicates_removed": 0,
        "nulls_handled": 0,
        "last_latency_ms": 0.0,
        "interval_seconds": settings.INTERVAL_METEO_AQ_SECONDS,
        "next_refresh_utc": datetime.now(timezone.utc).isoformat(),
        "error_message": None
    }
}

async def execute_ingestion_job(source_key: str, fetch_fn):
    stat = SOURCE_STATUS[source_key]
    try:
        records, status, latency_ms, dups, nulls = await fetch_fn()
        now_dt = datetime.now(timezone.utc)
        stat["last_refresh_utc"] = now_dt.isoformat()
        stat["status"] = status
        stat["records_ingested"] = len(records)
        stat["duplicates_removed"] = dups
        stat["nulls_handled"] = nulls
        stat["last_latency_ms"] = latency_ms
        stat["next_refresh_utc"] = (now_dt + timedelta(seconds=stat["interval_seconds"])).isoformat()
        stat["error_message"] = None
        
        if records:
            upsert_hazards(records)
            for rec in records:
                if rec.get("severity_score", 0.0) >= 80.0 or rec.get("severity_level") == "extreme":
                    await broadcaster.broadcast_alert(rec)
                else:
                    await broadcaster.broadcast_event(rec)
                    
        log_data_quality(source_key, status, len(records), dups, nulls, latency_ms)
    except Exception as e:
        logger.error("Job failed for %s: %s", source_key, e)
        stat["status"] = "error"
        stat["error_message"] = str(e)
        log_data_quality(source_key, "error", 0, 0, 0, 0.0, str(e))

scheduler = AsyncIOScheduler()

def start_scheduler():
    scheduler.add_job(
        execute_ingestion_job,
        "interval",
        args=["USGS", fetch_usgs_earthquakes],
        seconds=settings.INTERVAL_USGS_SECONDS,
        id="job_usgs"
    )
    scheduler.add_job(
        execute_ingestion_job,
        "interval",
        args=["NASA_FIRMS", fetch_firms_wildfires],
        seconds=settings.INTERVAL_FIRMS_SECONDS,
        id="job_firms"
    )
    scheduler.add_job(
        execute_ingestion_job,
        "interval",
        args=["NASA_EONET", fetch_eonet_events],
        seconds=settings.INTERVAL_EONET_SECONDS,
        id="job_eonet"
    )
    scheduler.add_job(
        execute_ingestion_job,
        "interval",
        args=["GDACS", fetch_gdacs_alerts],
        seconds=settings.INTERVAL_GDACS_SECONDS,
        id="job_gdacs"
    )
    scheduler.add_job(
        execute_ingestion_job,
        "interval",
        args=["OPEN_METEO_WEATHER", fetch_weather_and_monsoon],
        seconds=settings.INTERVAL_METEO_WEATHER_SECONDS,
        id="job_weather"
    )
    scheduler.add_job(
        execute_ingestion_job,
        "interval",
        args=["OPEN_METEO_FLOOD", fetch_flood_discharge],
        seconds=settings.INTERVAL_METEO_FLOOD_SECONDS,
        id="job_flood"
    )
    scheduler.add_job(
        execute_ingestion_job,
        "interval",
        args=["OPEN_METEO_AQ", fetch_air_quality],
        seconds=settings.INTERVAL_METEO_AQ_SECONDS,
        id="job_aq"
    )
    scheduler.start()
    logger.info("APScheduler started with 7 ingestion pipelines.")

async def run_initial_ingest():
    """Initial run of all pipelines on startup."""
    logger.info("Starting initial ingestion across all 7 hazard pipelines...")
    await asyncio.gather(
        execute_ingestion_job("USGS", fetch_usgs_earthquakes),
        execute_ingestion_job("NASA_FIRMS", fetch_firms_wildfires),
        execute_ingestion_job("NASA_EONET", fetch_eonet_events),
        execute_ingestion_job("GDACS", fetch_gdacs_alerts),
        execute_ingestion_job("OPEN_METEO_WEATHER", fetch_weather_and_monsoon),
        execute_ingestion_job("OPEN_METEO_FLOOD", fetch_flood_discharge),
        execute_ingestion_job("OPEN_METEO_AQ", fetch_air_quality),
        return_exceptions=True
    )
    logger.info("Initial ingestion complete.")

def get_data_quality_report() -> List[Dict[str, Any]]:
    report = []
    now = datetime.now(timezone.utc)
    for k, v in SOURCE_STATUS.items():
        try:
            next_dt = datetime.fromisoformat(v["next_refresh_utc"])
            countdown = max(0, int((next_dt - now).total_seconds()))
        except Exception:
            countdown = v["interval_seconds"]
            
        report.append({
            "source_key": k,
            "source": v["source"],
            "last_refresh_utc": v["last_refresh_utc"],
            "status": v["status"],
            "records_ingested": v["records_ingested"],
            "duplicates_removed": v["duplicates_removed"],
            "nulls_handled": v["nulls_handled"],
            "last_latency_ms": v["last_latency_ms"],
            "next_refresh_in_seconds": countdown,
            "error_message": v["error_message"]
        })
    return report
