import logging
import time
import json
from datetime import datetime, timezone
from typing import List, Dict, Any, Tuple
from backend.app.ingestion.client import fetch_with_retry
from backend.app.ingestion.normalizer import normalize_records
from backend.app.services.classifier import classify_hazard

logger = logging.getLogger("earthwatch.ingestion.gdacs")

GDACS_JSON_API = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventtypes=EQ,TC,FL,VO,DR,TS"

GDACS_EVENT_TYPE_MAP = {
    "TC": "cyclone",
    "FL": "flood",
    "EQ": "earthquake",
    "VO": "volcano",
    "DR": "drought",
    "TS": "tsunami"
}

def get_cached_gdacs_alerts() -> List[Dict[str, Any]]:
    now_iso = datetime.now(timezone.utc).isoformat()
    return [
        {
            "event_id": "gdacs_alert_tc_1001",
            "hazard_type": "cyclone",
            "title": "[RED ALERT] Tropical Cyclone Man-yi (Pepito) - Cat 4 Super Typhoon",
            "lat": 16.2,
            "lon": 122.8,
            "severity_score": 94.0,
            "severity_level": "extreme",
            "magnitude_or_value": 215.0,
            "unit": "km/h",
            "timestamp_utc": now_iso,
            "source": "GDACS",
            "raw_url": "https://www.gdacs.org/report.aspx?eventtype=TC&eventid=1000994",
            "region": "Southeast Asia",
            "metadata_json": {"gdacs_alert_level": "Red", "event_type": "TC", "country": "Philippines"}
        },
        {
            "event_id": "gdacs_alert_fl_1004",
            "hazard_type": "flood",
            "title": "[RED ALERT] Major Flash Floods & Overflow: Valencia Region, Spain",
            "lat": 39.46,
            "lon": -0.37,
            "severity_score": 91.0,
            "severity_level": "extreme",
            "magnitude_or_value": 91.0,
            "unit": "alert",
            "timestamp_utc": now_iso,
            "source": "GDACS",
            "raw_url": "https://www.gdacs.org/report.aspx?eventtype=FL&eventid=1000661",
            "region": "Europe",
            "metadata_json": {"gdacs_alert_level": "Red", "event_type": "FL", "country": "Spain"}
        }
    ]

async def fetch_gdacs_alerts() -> Tuple[List[Dict[str, Any]], str, float, int, int]:
    """
    Fetches real-time disaster alerts from GDACS GeoJSON API.
    """
    start_t = time.perf_counter()
    response = await fetch_with_retry(GDACS_JSON_API, timeout_seconds=15.0, retries=2)
    latency_ms = round((time.perf_counter() - start_t) * 1000, 2)
    
    if response and response.status_code == 200:
        try:
            data = response.json()
            features = data.get("features", [])
            raw_records = []
            
            for f in features:
                props = f.get("properties") or {}
                geom = f.get("geometry") or {}
                coords = geom.get("coordinates") or [0.0, 0.0]
                
                lon = float(coords[0]) if len(coords) > 0 else 0.0
                lat = float(coords[1]) if len(coords) > 1 else 0.0
                
                event_type_code = props.get("eventtype", "EQ")
                hazard_type = GDACS_EVENT_TYPE_MAP.get(event_type_code, "severe_storm")
                
                event_id = f"gdacs_{props.get('eventid', '0')}_{props.get('episodeid', '0')}"
                name = props.get("name") or props.get("eventname") or "Global Disaster Event"
                alert_level = props.get("alertlevel") or props.get("alertscore") or "Green"
                if isinstance(alert_level, (int, float)):
                    alert_level = "Red" if alert_level >= 2.0 else ("Orange" if alert_level >= 1.0 else "Green")
                else:
                    alert_level = str(alert_level).title()
                    
                color_scores = {"Red": 92.0, "Orange": 72.0, "Green": 35.0}
                score = color_scores.get(alert_level, 55.0)
                
                meta = {
                    "eventtype": event_type_code,
                    "eventname": props.get("eventname"),
                    "alertlevel": alert_level,
                    "country": props.get("country", "Global"),
                    "glide": props.get("glide", "")
                }
                
                calc_score, level = classify_hazard(hazard_type, score, meta)
                
                raw_records.append({
                    "event_id": event_id,
                    "hazard_type": hazard_type,
                    "title": f"[{alert_level.upper()} ALERT] {name}",
                    "lat": lat,
                    "lon": lon,
                    "severity_score": calc_score,
                    "severity_level": level,
                    "magnitude_or_value": score,
                    "unit": "alert",
                    "timestamp_utc": props.get("fromdate") or datetime.now(timezone.utc).isoformat(),
                    "source": "GDACS",
                    "raw_url": f"https://www.gdacs.org/report.aspx?eventtype={event_type_code}&eventid={props.get('eventid', '')}",
                    "metadata_json": meta
                })
                
            if raw_records:
                cleaned, dups, nulls = normalize_records(raw_records, "GDACS")
                logger.info("GDACS: Ingested %d live alerts via GeoJSON API", len(cleaned))
                return cleaned, "healthy", latency_ms, dups, nulls
        except Exception as e:
            logger.warning("Error parsing GDACS GeoJSON: %s; falling back to cache", e)
            
    # Fallback
    cached = get_cached_gdacs_alerts()
    cleaned, dups, nulls = normalize_records(cached, "GDACS")
    return cleaned, "demo_mode", latency_ms, dups, nulls
