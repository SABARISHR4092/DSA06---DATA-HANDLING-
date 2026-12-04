from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field

class HazardEvent(BaseModel):
    event_id: str = Field(..., description="Unique event identifier across sources")
    hazard_type: str = Field(..., description="Type of hazard (e.g. earthquake, wildfire, cyclone, flood, volcano, severe_storm, monsoon_rain, air_quality)")
    title: str = Field(..., description="Human-readable title/description")
    lat: float = Field(..., ge=-90.0, le=90.0)
    lon: float = Field(..., ge=-180.0, le=180.0)
    severity_score: float = Field(..., ge=0.0, le=100.0, description="Normalized score from 0 to 100")
    severity_level: str = Field(..., description="low, moderate, high, or extreme")
    magnitude_or_value: float = Field(..., description="Primary numerical metric")
    unit: str = Field(..., description="Unit of measurement (mag, MW, mm/h, AQI, m³/s, km/h)")
    timestamp_utc: str = Field(..., description="ISO 8601 UTC timestamp")
    source: str = Field(..., description="Data provider code (USGS, NASA_FIRMS, NASA_EONET, GDACS, OPEN_METEO)")
    raw_url: str = Field(..., description="External deep link to source bulletin or data")
    region: Optional[str] = Field(default="Global", description="Continent or primary region")
    metadata_json: Optional[str] = Field(default="{}", description="JSON string of source-specific attributes")
    created_at: Optional[str] = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class HazardFilter(BaseModel):
    hazard_types: Optional[List[str]] = None
    min_severity: Optional[float] = None
    severity_levels: Optional[List[str]] = None
    time_window: Optional[str] = "24h" # "24h", "7d", "30d", "all"
    region: Optional[str] = None
    search: Optional[str] = None
    limit: Optional[int] = 1000

class DataQualityRecord(BaseModel):
    source: str
    last_refresh_utc: str
    status: str # "healthy", "degraded", "demo_mode", "error"
    records_ingested: int
    duplicates_removed: int
    nulls_handled: int
    last_latency_ms: float
    next_refresh_in_seconds: int
    error_message: Optional[str] = None

class KPISummary(BaseModel):
    total_active_events: int
    strongest_earthquake: Optional[Dict[str, Any]] = None
    wildfire_detections_24h: int
    active_alerts_count: int
    most_affected_region: str
    global_risk_index: float
    hazard_counts_by_type: Dict[str, int]
    hazard_counts_by_severity: Dict[str, int]
    timestamp_utc: str
