import json
import logging
from pathlib import Path
from typing import Tuple, Dict, Any
from backend.app.config import settings

logger = logging.getLogger("earthwatch.classifier")

_RULES = None

def get_rules() -> Dict[str, Any]:
    global _RULES
    if _RULES is None:
        try:
            with open(settings.SEVERITY_RULES_PATH, "r", encoding="utf-8") as f:
                _RULES = json.load(f)
        except Exception as e:
            logger.error("Failed to load severity rules from %s: %s", settings.SEVERITY_RULES_PATH, e)
            _RULES = {}
    return _RULES

def classify_hazard(hazard_type: str, magnitude_or_value: float, metadata: Dict[str, Any] = None) -> Tuple[float, str]:
    """
    Computes a normalized severity_score (0.0 to 100.0) and severity_level
    (low, moderate, high, extreme) based on hazard type, magnitude, and metadata.
    """
    rules = get_rules()
    hazard_rules = rules.get("hazard_rules", {}).get(hazard_type.lower(), {})
    
    score = 0.0
    val = float(magnitude_or_value) if magnitude_or_value is not None else 0.0
    meta = metadata or {}
    
    if hazard_type == "earthquake":
        # Mag 3.0 -> 0, Mag 8.0 -> 100
        score = min(100.0, max(0.0, (val - 3.0) / 5.0 * 100.0))
        depth = meta.get("depth_km", 50.0)
        if depth and depth < 20.0:
            score += 5.0 # Shallow earthquakes cause more surface damage
        if meta.get("tsunami", 0) == 1:
            score += 15.0
            
    elif hazard_type == "wildfire":
        # FRP (MW): 0 -> 15, 250+ -> 100
        score = min(100.0, max(15.0, (val / 250.0) * 100.0))
        brightness = meta.get("brightness", 300.0)
        if brightness and brightness > 370.0:
            score += 10.0
            
    elif hazard_type == "cyclone":
        # Wind gusts in km/h: 63 km/h (tropical storm) to 220+ km/h (Category 5)
        score = min(100.0, max(20.0, (val / 220.0) * 100.0))
        
    elif hazard_type == "severe_storm":
        # Wind gusts in km/h
        score = min(100.0, max(10.0, (val / 150.0) * 100.0))
        
    elif hazard_type == "monsoon_rain":
        # Precipitation rate in mm/h
        score = min(100.0, max(10.0, (val / 60.0) * 100.0))
        
    elif hazard_type == "flood":
        # Discharge in m³/s
        score = min(100.0, max(15.0, (val / 12000.0) * 100.0))
        
    elif hazard_type == "air_quality":
        # US AQI: 0 to 500
        score = min(100.0, max(0.0, (val / 400.0) * 100.0))
        
    elif hazard_type == "volcano":
        alert_color = str(meta.get("alert_level", "")).lower()
        if "red" in alert_color:
            score = 95.0
        elif "orange" in alert_color:
            score = 75.0
        elif "green" in alert_color:
            score = 40.0
        else:
            score = 65.0
            
    elif hazard_type == "tsunami":
        score = 92.0
    elif hazard_type == "landslide":
        score = 65.0
    elif hazard_type == "drought":
        score = 55.0
    else:
        score = min(100.0, max(10.0, val))
        
    score = round(min(100.0, max(0.0, score)), 1)
    
    # Categorize severity level
    if score >= 80.0:
        level = "extreme"
    elif score >= 60.0:
        level = "high"
    elif score >= 30.0:
        level = "moderate"
    else:
        level = "low"
        
    return score, level
