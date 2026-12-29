import logging
import time
from typing import List, Dict, Any, Tuple
from backend.app.ingestion.client import fetch_with_retry
from backend.app.ingestion.normalizer import normalize_records
from backend.app.services.classifier import classify_hazard

logger = logging.getLogger("earthwatch.ingestion.eonet")

EONET_V3_URL = "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30"

CATEGORY_MAP = {
    "severeStorms": "severe_storm",
    "volcanoes": "volcano",
    "floods": "flood",
    "landslides": "landslide",
    "seaLakeIce": "severe_storm",
    "wildfires": "wildfire",
    "dustHaze": "air_quality",
    "tempExtremes": "severe_storm",
    "drought": "drought"
}

async def fetch_eonet_events() -> Tuple[List[Dict[str, Any]], str, float, int, int]:
    """
    Fetches active natural events from NASA EONET v3.
    """
    start_t = time.perf_counter()
    response = await fetch_with_retry(EONET_V3_URL, timeout_seconds=20.0)
    latency_ms = round((time.perf_counter() - start_t) * 1000, 2)
    
    if not response or response.status_code != 200:
        logger.error("Failed to fetch NASA EONET v3 events")
        return [], "error", latency_ms, 0, 0
        
    try:
        data = response.json()
        events = data.get("events", [])
        raw_records = []
        
        for ev in events:
            ev_id = f"eonet_{ev.get('id')}"
            title = ev.get("title", "Natural Event")
            categories = ev.get("categories", [])
            cat_id = categories[0].get("id") if categories else "severeStorms"
            hazard_type = CATEGORY_MAP.get(cat_id, "severe_storm")
            
            # Geometry can be Point or Polygon; pick latest Point geometry
            geometries = ev.get("geometry", [])
            if not geometries:
                continue
                
            latest_geom = geometries[-1]
            coords = latest_geom.get("coordinates") or [0.0, 0.0]
            
            # If coordinates are nested (e.g. polygon), flatten or take centroid
            if isinstance(coords[0], list):
                coords = coords[0][0] if isinstance(coords[0][0], list) else coords[0]
                
            lon = float(coords[0])
            lat = float(coords[1])
            date_str = latest_geom.get("date")
            
            sources = ev.get("sources", [])
            raw_url = sources[0].get("url") if sources else "https://eonet.gsfc.nasa.gov/"
            
            # Determine magnitude / score
            magnitude = 65.0
            unit = "event"
            if hazard_type == "volcano":
                magnitude = 70.0
                unit = "alert"
            elif hazard_type == "cyclone" or hazard_type == "severe_storm":
                magnitude = 95.0
                unit = "km/h"
                
            meta = {
                "eonet_categories": [c.get("title") for c in categories],
                "sources": sources,
                "closed": ev.get("closed")
            }
            score, level = classify_hazard(hazard_type, magnitude, meta)
            
            raw_records.append({
                "event_id": ev_id,
                "hazard_type": hazard_type,
                "title": title,
                "lat": lat,
                "lon": lon,
                "severity_score": score,
                "severity_level": level,
                "magnitude_or_value": magnitude,
                "unit": unit,
                "timestamp_utc": date_str,
                "source": "NASA_EONET",
                "raw_url": raw_url,
                "metadata_json": meta
            })
            
        cleaned, dups, nulls = normalize_records(raw_records, "NASA_EONET")
        logger.info("NASA EONET: Ingested %d natural events", len(cleaned))
        return cleaned, "healthy", latency_ms, dups, nulls
    except Exception as e:
        logger.error("Error parsing NASA EONET response: %s", e)
        return [], "error", latency_ms, 0, 0
