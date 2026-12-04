import logging
import time
from typing import List, Dict, Any, Tuple
from backend.app.ingestion.client import fetch_with_retry
from backend.app.ingestion.normalizer import normalize_records
from backend.app.services.classifier import classify_hazard

logger = logging.getLogger("earthwatch.ingestion.usgs")

USGS_ALL_DAY_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson"
USGS_ALL_WEEK_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson"

async def fetch_usgs_earthquakes(use_week: bool = False) -> Tuple[List[Dict[str, Any]], str, float, int, int]:
    """
    Fetches real-time earthquakes from USGS GeoJSON feed.
    Returns: (cleaned_records, status, latency_ms, dups_removed, nulls_handled)
    """
    url = USGS_ALL_WEEK_URL if use_week else USGS_ALL_DAY_URL
    start_t = time.perf_counter()
    
    response = await fetch_with_retry(url, timeout_seconds=15.0)
    latency_ms = round((time.perf_counter() - start_t) * 1000, 2)
    
    if not response or response.status_code != 200:
        logger.error("Failed to fetch USGS earthquakes")
        return [], "error", latency_ms, 0, 0
        
    try:
        data = response.json()
        features = data.get("features", [])
        raw_records = []
        
        for feat in features:
            props = feat.get("properties") or {}
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or [0.0, 0.0, 0.0]
            
            lon = float(coords[0]) if len(coords) > 0 else 0.0
            lat = float(coords[1]) if len(coords) > 1 else 0.0
            depth_km = float(coords[2]) if len(coords) > 2 else 10.0
            
            mag = float(props.get("mag")) if props.get("mag") is not None else 0.0
            eq_id = f"usgs_{feat.get('id', str(props.get('time', '')))}"
            title = props.get("title") or f"M {mag:.1f} Earthquake"
            ts = props.get("time") # epoch ms
            tsunami = int(props.get("tsunami") or 0)
            url_link = props.get("url") or f"https://earthquake.usgs.gov/earthquakes/eventpage/{feat.get('id')}"
            
            meta = {
                "depth_km": depth_km,
                "tsunami": tsunami,
                "mag_type": props.get("magType", "unknown"),
                "status": props.get("status", "reviewed"),
                "significance": props.get("sig", 0),
                "place": props.get("place", "")
            }
            
            score, level = classify_hazard("earthquake", mag, meta)
            
            raw_records.append({
                "event_id": eq_id,
                "hazard_type": "earthquake",
                "title": title,
                "lat": lat,
                "lon": lon,
                "severity_score": score,
                "severity_level": level,
                "magnitude_or_value": mag,
                "unit": "mag",
                "timestamp_utc": ts,
                "source": "USGS",
                "raw_url": url_link,
                "metadata_json": meta
            })
            
        cleaned, dups, nulls = normalize_records(raw_records, "USGS")
        logger.info("USGS: Ingested %d earthquakes (%d dups, %d nulls patched)", len(cleaned), dups, nulls)
        return cleaned, "healthy", latency_ms, dups, nulls
    except Exception as e:
        logger.error("Error processing USGS response: %s", e)
        return [], "error", latency_ms, 0, 0
