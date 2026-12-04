import pandas as pd
import numpy as np
import logging
from datetime import datetime, timezone
import json
from typing import List, Dict, Any, Tuple
from dateutil import parser as dt_parser

logger = logging.getLogger("earthwatch.normalizer")

def estimate_region(lat: float, lon: float) -> str:
    """
    Approximates the continent or macro-geographic region from latitude and longitude.
    """
    try:
        lat = float(lat)
        lon = float(lon)
    except (ValueError, TypeError):
        return "Global"
        
    if lat > 60.0:
        return "Arctic"
    elif lat < -60.0:
        return "Antarctica"
        
    if -35.0 <= lat <= 38.0 and -18.0 <= lon <= 52.0:
        return "Africa"
    elif 35.0 <= lat <= 72.0 and -25.0 <= lon <= 45.0:
        return "Europe"
    elif 5.0 <= lat <= 75.0 and 45.0 <= lon <= 180.0:
        return "Asia"
    elif -10.0 <= lat <= 20.0 and 95.0 <= lon <= 155.0:
        return "Southeast Asia"
    elif -50.0 <= lat <= -10.0 and 110.0 <= lon <= 180.0:
        return "Oceania"
    elif 15.0 <= lat <= 72.0 and -170.0 <= lon <= -50.0:
        return "North America"
    elif -60.0 <= lat <= 15.0 and -90.0 <= lon <= -30.0:
        return "South America"
        
    return "Global"

def normalize_records(raw_records: List[Dict[str, Any]], source_name: str) -> Tuple[List[Dict[str, Any]], int, int]:
    """
    Performs data cleaning with Pandas:
    1. Deduplication by event_id or composite lat+lon+timestamp.
    2. Imputation of null values.
    3. Parsing and normalization of timestamps to UTC ISO 8601 strings.
    4. Region assignment.
    Returns: (cleaned_records, duplicates_removed, nulls_handled)
    """
    if not raw_records:
        return [], 0, 0
        
    initial_count = len(raw_records)
    df = pd.DataFrame(raw_records)
    
    # 1. Deduplicate by event_id if present, else lat+lon+timestamp
    if "event_id" in df.columns:
        df = df.drop_duplicates(subset=["event_id"], keep="last")
    elif {"lat", "lon", "timestamp_utc"}.issubset(df.columns):
        df = df.drop_duplicates(subset=["lat", "lon", "timestamp_utc"], keep="last")
        
    duplicates_removed = initial_count - len(df)
    
    # 2. Track & Handle nulls
    nulls_handled = int(df.isnull().sum().sum())
    
    # Fill mandatory fields with safe defaults
    if "title" in df.columns:
        df["title"] = df["title"].fillna("Untitled Hazard Event")
    if "lat" in df.columns:
        df["lat"] = pd.to_numeric(df["lat"], errors="coerce").fillna(0.0)
    if "lon" in df.columns:
        df["lon"] = pd.to_numeric(df["lon"], errors="coerce").fillna(0.0)
    if "magnitude_or_value" in df.columns:
        df["magnitude_or_value"] = pd.to_numeric(df["magnitude_or_value"], errors="coerce").fillna(0.0)
    if "unit" in df.columns:
        df["unit"] = df["unit"].fillna("unknown")
    if "raw_url" in df.columns:
        df["raw_url"] = df["raw_url"].fillna("")
        
    # 3. Normalize timestamps to ISO 8601 UTC
    now_utc = datetime.now(timezone.utc).isoformat()
    def parse_to_utc(ts):
        if pd.isnull(ts) or not ts:
            return now_utc
        if isinstance(ts, (int, float)):
            # Handle epoch milliseconds or seconds
            if ts > 1e11: # milliseconds
                return datetime.fromtimestamp(ts / 1000.0, timezone.utc).isoformat()
            return datetime.fromtimestamp(ts, timezone.utc).isoformat()
        try:
            parsed = dt_parser.parse(str(ts))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc).isoformat()
        except Exception:
            return now_utc
            
    if "timestamp_utc" in df.columns:
        df["timestamp_utc"] = df["timestamp_utc"].apply(parse_to_utc)
    else:
        df["timestamp_utc"] = now_utc
        
    # 4. Assign region if missing or generic
    if "region" not in df.columns or df["region"].isnull().all():
        df["region"] = df.apply(lambda r: estimate_region(r["lat"], r["lon"]), axis=1)
    else:
        df["region"] = df["region"].fillna("Global")
        
    if "metadata_json" not in df.columns:
        df["metadata_json"] = "{}"
    else:
        df["metadata_json"] = df["metadata_json"].apply(
            lambda x: json.dumps(x) if isinstance(x, dict) else (x if x else "{}")
        )
        
    if "created_at" not in df.columns:
        df["created_at"] = now_utc
        
    cleaned_records = df.to_dict(orient="records")
    return cleaned_records, duplicates_removed, nulls_handled
