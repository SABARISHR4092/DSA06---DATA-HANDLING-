import logging
import time
import asyncio
from datetime import datetime, timezone
from typing import List, Dict, Any, Tuple
from backend.app.ingestion.client import fetch_with_retry
from backend.app.ingestion.normalizer import normalize_records
from backend.app.services.classifier import classify_hazard

logger = logging.getLogger("earthwatch.ingestion.weather")

WEATHER_MONITOR_POINTS = [
    # South Asia Monsoon Belt
    {"name": "Mumbai, India", "lat": 19.07, "lon": 72.87, "is_monsoon_zone": True, "region": "Asia"},
    {"name": "Kolkata, India", "lat": 22.57, "lon": 88.36, "is_monsoon_zone": True, "region": "Asia"},
    {"name": "Western Ghats / Kochi, India", "lat": 9.93, "lon": 76.26, "is_monsoon_zone": True, "region": "Asia"},
    {"name": "Colombo, Sri Lanka", "lat": 6.92, "lon": 79.86, "is_monsoon_zone": True, "region": "Asia"},
    {"name": "Dhaka, Bangladesh", "lat": 23.81, "lon": 90.41, "is_monsoon_zone": True, "region": "Asia"},
    {"name": "Bay of Bengal Trough", "lat": 14.50, "lon": 88.00, "is_monsoon_zone": True, "region": "Asia"},
    
    # Southeast Asia Monsoon Belt
    {"name": "Manila / Luzon, Philippines", "lat": 14.59, "lon": 120.98, "is_monsoon_zone": True, "region": "Southeast Asia"},
    {"name": "Bangkok, Thailand", "lat": 13.75, "lon": 100.50, "is_monsoon_zone": True, "region": "Southeast Asia"},
    {"name": "Jakarta, Indonesia", "lat": -6.20, "lon": 106.84, "is_monsoon_zone": True, "region": "Southeast Asia"},
    {"name": "Da Nang, Vietnam", "lat": 16.05, "lon": 108.20, "is_monsoon_zone": True, "region": "Southeast Asia"},
    
    # West Africa Monsoon Belt
    {"name": "Lagos, Nigeria", "lat": 6.52, "lon": 3.37, "is_monsoon_zone": True, "region": "Africa"},
    {"name": "Abidjan, Ivory Coast", "lat": 5.36, "lon": -4.00, "is_monsoon_zone": True, "region": "Africa"},
    {"name": "Freetown, Sierra Leone", "lat": 8.48, "lon": -13.23, "is_monsoon_zone": True, "region": "Africa"},
    
    # Amazon Tropical Wet Zone
    {"name": "Manaus, Brazil", "lat": -3.11, "lon": -60.02, "is_monsoon_zone": True, "region": "South America"},
    {"name": "Belém, Brazil", "lat": -1.45, "lon": -48.50, "is_monsoon_zone": True, "region": "South America"},
    
    # Northern Australia Wet Belt
    {"name": "Darwin, Australia", "lat": -12.46, "lon": 130.84, "is_monsoon_zone": True, "region": "Oceania"},
    {"name": "Cairns, Australia", "lat": -16.91, "lon": 145.77, "is_monsoon_zone": True, "region": "Oceania"},
    
    # Key Global Metropolitan Centers
    {"name": "Tokyo, Japan", "lat": 35.67, "lon": 139.65, "is_monsoon_zone": False, "region": "Asia"},
    {"name": "Hong Kong", "lat": 22.31, "lon": 114.16, "is_monsoon_zone": False, "region": "Asia"},
    {"name": "New York, USA", "lat": 40.71, "lon": -74.00, "is_monsoon_zone": False, "region": "North America"},
    {"name": "Miami, USA", "lat": 25.76, "lon": -80.19, "is_monsoon_zone": False, "region": "North America"},
    {"name": "London, UK", "lat": 51.50, "lon": -0.12, "is_monsoon_zone": False, "region": "Europe"},
    {"name": "Reykjavik, Iceland", "lat": 64.14, "lon": -21.94, "is_monsoon_zone": False, "region": "Europe"},
    {"name": "Cape Town, South Africa", "lat": -33.92, "lon": 18.42, "is_monsoon_zone": False, "region": "Africa"},
    {"name": "Sydney, Australia", "lat": -33.86, "lon": 151.20, "is_monsoon_zone": False, "region": "Oceania"},
    {"name": "Buenos Aires, Argentina", "lat": -34.60, "lon": -58.38, "is_monsoon_zone": False, "region": "South America"}
]

OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

async def fetch_weather_and_monsoon() -> Tuple[List[Dict[str, Any]], str, float, int, int]:
    """
    Polls Open-Meteo Forecast API.
    Derives 'monsoon_rain' for rainfall in monsoon belts, or 'severe_storm' for high winds.
    Methodology Note: Real-time monsoon activity is derived from live precipitation intensity
    over historically bounded monsoon corridors.
    """
    start_t = time.perf_counter()
    raw_records = []
    now_utc = datetime.now(timezone.utc).isoformat()
    
    async def probe_point(pt):
        params = {
            "latitude": pt["lat"],
            "longitude": pt["lon"],
            "current": "temperature_2m,precipitation,rain,weather_code,wind_speed_10m,wind_gusts_10m"
        }
        res = await fetch_with_retry(OPEN_METEO_FORECAST_URL, params=params, timeout_seconds=8.0)
        if not res or res.status_code != 200:
            return None
        try:
            data = res.json().get("current", {})
            precip = float(data.get("precipitation") or 0.0)
            gusts = float(data.get("wind_gusts_10m") or 0.0)
            temp = float(data.get("temperature_2m") or 25.0)
            
            # Condition 1: Monsoon Zone rainfall
            if pt["is_monsoon_zone"] and precip >= 0.1:
                score, level = classify_hazard("monsoon_rain", precip, {"wind_gusts": gusts, "temp": temp})
                return {
                    "event_id": f"monsoon_{pt['lat']}_{pt['lon']}_{now_utc[:13]}",
                    "hazard_type": "monsoon_rain",
                    "title": f"Derived Monsoon Rain: {pt['name']} ({precip:.1f} mm/h)",
                    "lat": pt["lat"],
                    "lon": pt["lon"],
                    "severity_score": score,
                    "severity_level": level,
                    "magnitude_or_value": precip,
                    "unit": "mm/h",
                    "timestamp_utc": now_utc,
                    "source": "OPEN_METEO_WEATHER",
                    "raw_url": f"https://open-meteo.com/en/docs?latitude={pt['lat']}&longitude={pt['lon']}",
                    "region": pt["region"],
                    "metadata_json": {
                        "derived_monsoon_methodology": "Precipitation rate threshold over active monsoon basin",
                        "precipitation_mm_h": precip,
                        "wind_gusts_kmh": gusts,
                        "temperature_c": temp
                    }
                }
            # Condition 2: High wind gusts or notable storm
            elif gusts >= 35.0 or precip >= 1.0:
                val = max(gusts, precip * 5.0)
                score, level = classify_hazard("severe_storm", val, {"wind_gusts": gusts, "precip": precip})
                return {
                    "event_id": f"storm_{pt['lat']}_{pt['lon']}_{now_utc[:13]}",
                    "hazard_type": "severe_storm",
                    "title": f"Severe Wind/Gust: {pt['name']} ({gusts:.1f} km/h)",
                    "lat": pt["lat"],
                    "lon": pt["lon"],
                    "severity_score": score,
                    "severity_level": level,
                    "magnitude_or_value": gusts,
                    "unit": "km/h",
                    "timestamp_utc": now_utc,
                    "source": "OPEN_METEO_WEATHER",
                    "raw_url": "https://open-meteo.com/",
                    "region": pt["region"],
                    "metadata_json": {"wind_gusts_kmh": gusts, "precipitation_mm_h": precip, "temperature_c": temp}
                }
        except Exception as e:
            logger.debug("Error probing weather point %s: %s", pt["name"], e)
        return None

    tasks = [probe_point(pt) for pt in WEATHER_MONITOR_POINTS]
    results = await asyncio.gather(*tasks, return_exceptions=True)
    
    for r in results:
        if isinstance(r, dict):
            raw_records.append(r)
            
    latency_ms = round((time.perf_counter() - start_t) * 1000, 2)
    cleaned, dups, nulls = normalize_records(raw_records, "OPEN_METEO_WEATHER")
    logger.info("Open-Meteo Weather: Detected %d weather/monsoon events", len(cleaned))
    return cleaned, "healthy", latency_ms, dups, nulls
