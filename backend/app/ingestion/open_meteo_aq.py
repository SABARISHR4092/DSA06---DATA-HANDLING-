import logging
import time
import asyncio
from datetime import datetime, timezone
from typing import List, Dict, Any, Tuple
from backend.app.ingestion.client import fetch_with_retry
from backend.app.ingestion.normalizer import normalize_records
from backend.app.services.classifier import classify_hazard

logger = logging.getLogger("earthwatch.ingestion.air_quality")

AQ_MONITOR_CITIES = [
    {"city": "New Delhi, India", "lat": 28.61, "lon": 77.20, "region": "Asia"},
    {"city": "Lahore, Pakistan", "lat": 31.52, "lon": 74.35, "region": "Asia"},
    {"city": "Beijing, China", "lat": 39.90, "lon": 116.40, "region": "Asia"},
    {"city": "Cairo, Egypt", "lat": 30.04, "lon": 31.23, "region": "Africa"},
    {"city": "Jakarta, Indonesia", "lat": -6.20, "lon": 106.84, "region": "Southeast Asia"},
    {"city": "Bangkok, Thailand", "lat": 13.75, "lon": 100.50, "region": "Southeast Asia"},
    {"city": "Tehran, Iran", "lat": 35.68, "lon": 51.38, "region": "Asia"},
    {"city": "Los Angeles / Basin, USA", "lat": 34.05, "lon": -118.24, "region": "North America"},
    {"city": "Santiago, Chile", "lat": -33.44, "lon": -70.66, "region": "South America"},
    {"city": "São Paulo, Brazil", "lat": -23.55, "lon": -46.63, "region": "South America"},
    {"city": "Kolkata, India", "lat": 22.57, "lon": 88.36, "region": "Asia"},
    {"city": "Hanoi, Vietnam", "lat": 21.02, "lon": 105.83, "region": "Southeast Asia"}
]

AQ_API_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"

async def fetch_air_quality() -> Tuple[List[Dict[str, Any]], str, float, int, int]:
    """
    Fetches PM2.5 and US AQI from Open-Meteo Air Quality API.
    Identifies moderate, unhealthy, and hazardous air pollution / smoke events.
    """
    start_t = time.perf_counter()
    raw_records = []
    now_utc = datetime.now(timezone.utc).isoformat()
    
    async def probe_city(c):
        params = {
            "latitude": c["lat"],
            "longitude": c["lon"],
            "current": "pm10,pm2_5,us_aqi,european_aqi"
        }
        res = await fetch_with_retry(AQ_API_URL, params=params, timeout_seconds=10.0)
        if not res or res.status_code != 200:
            return None
        try:
            curr = res.json().get("current", {})
            us_aqi = float(curr.get("us_aqi") or 0.0)
            pm2_5 = float(curr.get("pm2_5") or 0.0)
            pm10 = float(curr.get("pm10") or 0.0)
            
            # Record events where AQI >= 75 (Moderate to Hazardous)
            if us_aqi >= 75.0 or pm2_5 >= 35.0:
                score, level = classify_hazard("air_quality", us_aqi, {"pm2_5": pm2_5, "pm10": pm10})
                return {
                    "event_id": f"aq_{c['lat']}_{c['lon']}_{now_utc[:13]}",
                    "hazard_type": "air_quality",
                    "title": f"Air Quality Alert: {c['city']} (US AQI {us_aqi:.0f})",
                    "lat": c["lat"],
                    "lon": c["lon"],
                    "severity_score": score,
                    "severity_level": level,
                    "magnitude_or_value": us_aqi,
                    "unit": "AQI",
                    "timestamp_utc": now_utc,
                    "source": "OPEN_METEO_AQ",
                    "raw_url": f"https://open-meteo.com/en/docs/air-quality-api?latitude={c['lat']}&longitude={c['lon']}",
                    "region": c["region"],
                    "metadata_json": {
                        "city": c["city"],
                        "us_aqi": us_aqi,
                        "pm2_5_ug_m3": pm2_5,
                        "pm10_ug_m3": pm10
                    }
                }
        except Exception as e:
            logger.debug("Error probing air quality city %s: %s", c["city"], e)
        return None

    tasks = [probe_city(c) for c in AQ_MONITOR_CITIES]
    results = await asyncio.gather(*tasks, return_exceptions=True)
    
    for r in results:
        if isinstance(r, dict):
            raw_records.append(r)
            
    latency_ms = round((time.perf_counter() - start_t) * 1000, 2)
    cleaned, dups, nulls = normalize_records(raw_records, "OPEN_METEO_AQ")
    logger.info("Open-Meteo AQ: Ingested %d elevated air quality records", len(cleaned))
    return cleaned, "healthy", latency_ms, dups, nulls
