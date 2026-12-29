import logging
import time
import asyncio
from datetime import datetime, timezone
from typing import List, Dict, Any, Tuple
from backend.app.ingestion.client import fetch_with_retry
from backend.app.ingestion.normalizer import normalize_records
from backend.app.services.classifier import classify_hazard

logger = logging.getLogger("earthwatch.ingestion.flood")

# Major river basin monitoring locations
RIVER_BASINS = [
    {"basin": "Amazon River Basin", "country": "Brazil", "lat": -3.10, "lon": -60.02, "high_threshold": 80000.0, "region": "South America"},
    {"basin": "Congo River Basin", "country": "DR Congo", "lat": -4.32, "lon": 15.31, "high_threshold": 35000.0, "region": "Africa"},
    {"basin": "Mississippi River Delta", "country": "USA", "lat": 29.95, "lon": -90.07, "high_threshold": 12000.0, "region": "North America"},
    {"basin": "Ganges-Brahmaputra Basin", "country": "Bangladesh/India", "lat": 23.81, "lon": 90.41, "high_threshold": 20000.0, "region": "Asia"},
    {"basin": "Yangtze River Basin", "country": "China", "lat": 30.59, "lon": 114.30, "high_threshold": 25000.0, "region": "Asia"},
    {"basin": "Mekong River Basin", "country": "Vietnam/Cambodia", "lat": 10.03, "lon": 105.78, "high_threshold": 14000.0, "region": "Southeast Asia"},
    {"basin": "Danube River Basin", "country": "Romania/Hungary", "lat": 45.20, "lon": 28.50, "high_threshold": 6000.0, "region": "Europe"},
    {"basin": "Indus River Basin", "country": "Pakistan", "lat": 27.50, "lon": 68.80, "high_threshold": 8000.0, "region": "Asia"},
    {"basin": "Rhine River Basin", "country": "Germany/Netherlands", "lat": 51.90, "lon": 6.00, "high_threshold": 2200.0, "region": "Europe"},
    {"basin": "Nile River Basin", "country": "Egypt/Sudan", "lat": 30.04, "lon": 31.23, "high_threshold": 3000.0, "region": "Africa"}
]

FLOOD_API_URL = "https://flood-api.open-meteo.com/v1/flood"

async def fetch_flood_discharge() -> Tuple[List[Dict[str, Any]], str, float, int, int]:
    """
    Fetches river discharge forecasts from Open-Meteo Flood API.
    Identifies high discharge events and generates flood hazard records.
    """
    start_t = time.perf_counter()
    raw_records = []
    now_utc = datetime.now(timezone.utc).isoformat()
    
    async def probe_basin(b):
        params = {
            "latitude": b["lat"],
            "longitude": b["lon"],
            "daily": "river_discharge",
            "forecast_days": 1
        }
        res = await fetch_with_retry(FLOOD_API_URL, params=params, timeout_seconds=12.0)
        if not res or res.status_code != 200:
            return None
        try:
            data = res.json().get("daily", {})
            discharges = data.get("river_discharge", [])
            val = float(discharges[0]) if discharges and discharges[0] is not None else 0.0
            
            # Record if discharge is substantial
            if val > 500.0:
                score, level = classify_hazard("flood", val, {"basin": b["basin"], "high_threshold": b["high_threshold"]})
                return {
                    "event_id": f"flood_{b['lat']}_{b['lon']}_{now_utc[:10]}",
                    "hazard_type": "flood",
                    "title": f"River Discharge Alert: {b['basin']} ({val:,.0f} m³/s)",
                    "lat": b["lat"],
                    "lon": b["lon"],
                    "severity_score": score,
                    "severity_level": level,
                    "magnitude_or_value": val,
                    "unit": "m³/s",
                    "timestamp_utc": now_utc,
                    "source": "OPEN_METEO_FLOOD",
                    "raw_url": f"https://open-meteo.com/en/docs/flood-api?latitude={b['lat']}&longitude={b['lon']}",
                    "region": b["region"],
                    "metadata_json": {
                        "basin_name": b["basin"],
                        "country": b["country"],
                        "river_discharge_m3_s": val
                    }
                }
        except Exception as e:
            logger.debug("Error probing flood basin %s: %s", b["basin"], e)
        return None

    tasks = [probe_basin(b) for b in RIVER_BASINS]
    results = await asyncio.gather(*tasks, return_exceptions=True)
    
    for r in results:
        if isinstance(r, dict):
            raw_records.append(r)
            
    latency_ms = round((time.perf_counter() - start_t) * 1000, 2)
    cleaned, dups, nulls = normalize_records(raw_records, "OPEN_METEO_FLOOD")
    logger.info("Open-Meteo Flood: Ingested %d river basin discharge records", len(cleaned))
    return cleaned, "healthy", latency_ms, dups, nulls
