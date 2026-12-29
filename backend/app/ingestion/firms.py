import logging
import time
import json
import csv
import io
from pathlib import Path
from datetime import datetime, timezone
from typing import List, Dict, Any, Tuple
from backend.app.config import settings
from backend.app.ingestion.client import fetch_with_retry
from backend.app.ingestion.normalizer import normalize_records
from backend.app.services.classifier import classify_hazard

logger = logging.getLogger("earthwatch.ingestion.firms")

SAMPLE_CACHE_PATH = Path(settings.SAMPLE_CACHE_DIR) / "sample_firms.json"

def generate_fallback_wildfires() -> List[Dict[str, Any]]:
    """Generates realistic global wildfire sample detections if no key or offline."""
    now_iso = datetime.now(timezone.utc).isoformat()
    hotspots = [
        {"title": "Active Wildfire - Pantanal Wetlands, Brazil", "lat": -17.5, "lon": -57.2, "frp": 164.2, "brightness": 352.4, "reg": "South America"},
        {"title": "Bushfire Hotspot - Northern Territory, Australia", "lat": -13.8, "lon": 132.1, "frp": 128.5, "brightness": 348.0, "reg": "Oceania"},
        {"title": "Wildland Fire - Boreal Forest, Alberta Canada", "lat": 55.4, "lon": -115.3, "frp": 195.0, "brightness": 366.1, "reg": "North America"},
        {"title": "Agricultural Fire - Central Kalimantan, Indonesia", "lat": -2.2, "lon": 113.9, "frp": 85.3, "brightness": 334.8, "reg": "Southeast Asia"},
        {"title": "Savanna Burning - Katanga Basin, DR Congo", "lat": -9.2, "lon": 26.5, "frp": 112.0, "brightness": 341.2, "reg": "Africa"},
        {"title": "Chaparral Fire - Southern California, USA", "lat": 34.2, "lon": -118.4, "frp": 210.4, "brightness": 372.5, "reg": "North America"},
        {"title": "Forest Fire - Peloponnese, Greece", "lat": 37.6, "lon": 21.8, "frp": 98.7, "brightness": 339.0, "reg": "Europe"},
        {"title": "Wildfire Alert - Siberian Taiga, Russia", "lat": 61.2, "lon": 105.8, "frp": 145.6, "brightness": 355.2, "reg": "Asia"},
        {"title": "Grassland Fire - Cerrado Biome, Brazil", "lat": -12.1, "lon": -46.8, "frp": 118.0, "brightness": 345.5, "reg": "South America"},
        {"title": "Wildfire - Kimberley Region, Western Australia", "lat": -16.5, "lon": 125.7, "frp": 152.0, "brightness": 358.0, "reg": "Oceania"}
    ]
    records = []
    for idx, h in enumerate(hotspots):
        score, level = classify_hazard("wildfire", h["frp"], {"brightness": h["brightness"]})
        records.append({
            "event_id": f"firms_demo_{idx}_{int(time.time())}",
            "hazard_type": "wildfire",
            "title": h["title"],
            "lat": h["lat"],
            "lon": h["lon"],
            "severity_score": score,
            "severity_level": level,
            "magnitude_or_value": h["frp"],
            "unit": "MW",
            "timestamp_utc": now_iso,
            "source": "NASA_FIRMS",
            "raw_url": "https://firms.modaps.eosdis.nasa.gov/",
            "region": h["reg"],
            "metadata_json": {"brightness": h["brightness"], "confidence": "high", "is_demo": True}
        })
    return records

async def fetch_firms_wildfires() -> Tuple[List[Dict[str, Any]], str, float, int, int]:
    """
    Fetches active fires from NASA FIRMS VIIRS.
    If no key provided or request fails, seamlessly falls back to cached/sample data.
    """
    start_t = time.perf_counter()
    map_key = settings.NASA_FIRMS_MAP_KEY.strip()
    
    if map_key:
        url = f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{map_key}/VIIRS_SNPP_NRT/world/1"
        response = await fetch_with_retry(url, timeout_seconds=25.0)
        latency_ms = round((time.perf_counter() - start_t) * 1000, 2)
        
        if response and response.status_code == 200 and not response.text.startswith("Invalid"):
            try:
                reader = csv.DictReader(io.StringIO(response.text))
                raw_records = []
                for row in reader:
                    lat = float(row.get("latitude", 0.0))
                    lon = float(row.get("longitude", 0.0))
                    bright = float(row.get("bright_ti4", 300.0))
                    frp = float(row.get("frp", 10.0))
                    acq_date = row.get("acq_date", "")
                    acq_time = row.get("acq_time", "")
                    
                    ts_str = f"{acq_date}T{acq_time[:2]}:{acq_time[2:]}:00Z" if len(acq_time) >= 4 else datetime.now(timezone.utc).isoformat()
                    event_id = f"firms_{lat:.3f}_{lon:.3f}_{acq_date}_{acq_time}"
                    title = f"Wildfire VIIRS Hotspot (FRP {frp:.1f} MW)"
                    
                    meta = {
                        "brightness": bright,
                        "scan": row.get("scan"),
                        "track": row.get("track"),
                        "confidence": row.get("confidence", "nominal"),
                        "satellite": "VIIRS_SNPP_NRT"
                    }
                    score, level = classify_hazard("wildfire", frp, meta)
                    
                    raw_records.append({
                        "event_id": event_id,
                        "hazard_type": "wildfire",
                        "title": title,
                        "lat": lat,
                        "lon": lon,
                        "severity_score": score,
                        "severity_level": level,
                        "magnitude_or_value": frp,
                        "unit": "MW",
                        "timestamp_utc": ts_str,
                        "source": "NASA_FIRMS",
                        "raw_url": "https://firms.modaps.eosdis.nasa.gov/map/",
                        "metadata_json": meta
                    })
                    
                cleaned, dups, nulls = normalize_records(raw_records, "NASA_FIRMS")
                logger.info("NASA FIRMS: Ingested %d live wildfires", len(cleaned))
                return cleaned, "healthy", latency_ms, dups, nulls
            except Exception as e:
                logger.warning("Error parsing live FIRMS CSV: %s; falling back to cache", e)
    
    # Fallback to cache / demo generator
    latency_ms = round((time.perf_counter() - start_t) * 1000, 2)
    sample_records = generate_fallback_wildfires()
    logger.info("NASA FIRMS: Using %d cached/demo wildfire events (transparent fallback)", len(sample_records))
    return sample_records, "demo_mode", latency_ms, 0, 0
