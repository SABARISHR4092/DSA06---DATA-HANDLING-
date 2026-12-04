import json
import sqlite3
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional
from backend.app.database import get_db_connection
from backend.app.models import KPISummary


def _build_filter_clause(
    time_window: Optional[str] = None,
    region: Optional[str] = None,
    hazard_types: Optional[str] = None,
    min_severity: Optional[float] = None,
) -> tuple[str, list]:
    clauses = ["1=1"]
    params: list = []
    if hazard_types:
        types_list = [t.strip() for t in hazard_types.split(",") if t.strip()]
        if types_list:
            placeholders = ",".join(["?"] * len(types_list))
            clauses.append(f"hazard_type IN ({placeholders})")
            params.extend(types_list)
    if min_severity is not None and min_severity > 0:
        clauses.append("severity_score >= ?")
        params.append(min_severity)
    if region and region not in ("All", "Global"):
        clauses.append("region = ?")
        params.append(region)
    if time_window and time_window != "all":
        now_dt = datetime.now(timezone.utc)
        days_map = {"24h": 1, "7d": 7, "30d": 30}
        days = days_map.get(time_window, 7)
        clauses.append("timestamp_utc >= ?")
        params.append((now_dt - timedelta(days=days)).isoformat())
    return " AND ".join(clauses), params

def get_kpis() -> KPISummary:
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Total active events
    cursor.execute("SELECT COUNT(*) FROM hazards;")
    total_active = cursor.fetchone()[0]
    
    # Strongest earthquake
    cursor.execute("""
        SELECT * FROM hazards 
        WHERE hazard_type = 'earthquake' 
        ORDER BY magnitude_or_value DESC LIMIT 1;
    """)
    strongest_row = cursor.fetchone()
    strongest_eq = dict(strongest_row) if strongest_row else None
    
    # Wildfires in last 24h
    now_utc = datetime.now(timezone.utc)
    day_ago = (now_utc - timedelta(days=1)).isoformat()
    cursor.execute("""
        SELECT COUNT(*) FROM hazards 
        WHERE hazard_type = 'wildfire' AND timestamp_utc >= ?;
    """, (day_ago,))
    wildfire_24h = cursor.fetchone()[0]
    
    # Active high/extreme alerts
    cursor.execute("""
        SELECT COUNT(*) FROM hazards 
        WHERE severity_level IN ('high', 'extreme');
    """)
    active_alerts = cursor.fetchone()[0]
    
    # Most affected region
    cursor.execute("""
        SELECT region, COUNT(*) as cnt FROM hazards 
        WHERE region != 'Global' 
        GROUP BY region 
        ORDER BY cnt DESC LIMIT 1;
    """)
    region_row = cursor.fetchone()
    most_affected_reg = region_row[0] if region_row else "Global"
    
    # Global composite risk index (weighted average severity)
    cursor.execute("SELECT AVG(severity_score) FROM hazards;")
    avg_score = cursor.fetchone()[0] or 0.0
    global_risk = round(float(avg_score), 1)
    
    # Counts by hazard type
    cursor.execute("SELECT hazard_type, COUNT(*) FROM hazards GROUP BY hazard_type;")
    counts_by_type = {row[0]: row[1] for row in cursor.fetchall()}
    
    # Counts by severity level
    cursor.execute("SELECT severity_level, COUNT(*) FROM hazards GROUP BY severity_level;")
    counts_by_sev = {row[0]: row[1] for row in cursor.fetchall()}
    
    conn.close()
    
    return KPISummary(
        total_active_events=total_active,
        strongest_earthquake=strongest_eq,
        wildfire_detections_24h=wildfire_24h,
        active_alerts_count=active_alerts,
        most_affected_region=most_affected_reg,
        global_risk_index=global_risk,
        hazard_counts_by_type=counts_by_type,
        hazard_counts_by_severity=counts_by_sev,
        timestamp_utc=now_utc.isoformat()
    )

def get_time_series(time_window: str = "7d") -> Dict[str, Any]:
    """Generates time series line chart data grouped by day/hour and hazard type."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    days = 7
    if time_window == "24h":
        days = 1
    elif time_window == "30d":
        days = 30
        
    start_date = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    
    cursor.execute("""
        SELECT SUBSTR(timestamp_utc, 1, 10) as day, hazard_type, COUNT(*) 
        FROM hazards 
        WHERE timestamp_utc >= ? 
        GROUP BY day, hazard_type 
        ORDER BY day ASC;
    """, (start_date,))
    
    rows = cursor.fetchall()
    conn.close()
    
    days_set = sorted(list({r[0] for r in rows}))
    hazard_types = sorted(list({r[1] for r in rows}))
    
    series_map = {ht: [0] * len(days_set) for ht in hazard_types}
    day_indices = {d: idx for idx, d in enumerate(days_set)}
    
    for day, ht, count in rows:
        if day in day_indices and ht in series_map:
            series_map[ht][day_indices[day]] = count
            
    return {
        "dates": days_set,
        "hazard_types": hazard_types,
        "series": [{"name": ht, "data": series_map[ht]} for ht in hazard_types]
    }

def get_scatter_magnitude_depth() -> List[Dict[str, Any]]:
    """Fetches earthquakes with magnitude and depth for scatter analysis."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT event_id, title, magnitude_or_value, metadata_json, severity_score 
        FROM hazards 
        WHERE hazard_type = 'earthquake' 
        LIMIT 250;
    """)
    rows = cursor.fetchall()
    conn.close()
    
    points = []
    for r in rows:
        meta = json.loads(r["metadata_json"]) if r["metadata_json"] else {}
        depth = float(meta.get("depth_km") or 10.0)
        mag = float(r["magnitude_or_value"])
        points.append({
            "id": r["event_id"],
            "title": r["title"],
            "magnitude": mag,
            "depth_km": depth,
            "severity_score": r["severity_score"]
        })
    return points

def get_continent_radar() -> Dict[str, Any]:
    """Computes hazard distribution radar chart metrics across continents."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT region, hazard_type, COUNT(*) 
        FROM hazards 
        WHERE region != 'Global' 
        GROUP BY region, hazard_type;
    """)
    rows = cursor.fetchall()
    conn.close()
    
    continents = ["Asia", "North America", "South America", "Europe", "Africa", "Oceania"]
    hazard_types = ["earthquake", "wildfire", "severe_storm", "monsoon_rain", "flood", "air_quality"]
    
    matrix = {c: {ht: 0 for ht in hazard_types} for c in continents}
    for reg, ht, cnt in rows:
        if reg in matrix and ht in matrix[reg]:
            matrix[reg][ht] = cnt
            
    return {
        "indicators": [{"name": ht.replace("_", " ").title(), "max": 100} for ht in hazard_types],
        "continents": [
            {
                "name": c,
                "value": [matrix[c][ht] for ht in hazard_types]
            }
            for c in continents
        ]
    }

def get_sankey_data() -> Dict[str, Any]:
    """Generates nodes and links for Hazard Type -> Severity Level -> Continent flow."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Flow 1: Hazard Type -> Severity Level
    cursor.execute("""
        SELECT hazard_type, severity_level, COUNT(*) 
        FROM hazards 
        GROUP BY hazard_type, severity_level;
    """)
    flow1 = cursor.fetchall()
    
    # Flow 2: Severity Level -> Region
    cursor.execute("""
        SELECT severity_level, region, COUNT(*) 
        FROM hazards 
        WHERE region != 'Global' 
        GROUP BY severity_level, region;
    """)
    flow2 = cursor.fetchall()
    conn.close()
    
    nodes = set()
    links = []
    
    for ht, sl, cnt in flow1:
        n_source = ht.replace("_", " ").title()
        n_target = sl.title() + " Risk"
        nodes.add(n_source)
        nodes.add(n_target)
        links.append({"source": n_source, "target": n_target, "value": cnt})
        
    for sl, reg, cnt in flow2:
        n_source = sl.title() + " Risk"
        n_target = reg
        nodes.add(n_source)
        nodes.add(n_target)
        links.append({"source": n_source, "target": n_target, "value": cnt})
        
    return {
        "nodes": [{"name": n} for n in sorted(list(nodes))],
        "links": links
    }

def get_hierarchy_data() -> Dict[str, Any]:
    """Sunburst / Treemap dataset: Global -> Continent -> Hazard Type."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT region, hazard_type, COUNT(*) 
        FROM hazards 
        GROUP BY region, hazard_type;
    """)
    rows = cursor.fetchall()
    conn.close()
    
    tree = {"name": "Global Hazards", "children": []}
    region_map = {}
    
    for reg, ht, cnt in rows:
        reg_clean = reg if reg else "Other"
        if reg_clean not in region_map:
            reg_node = {"name": reg_clean, "children": []}
            region_map[reg_clean] = reg_node
            tree["children"].append(reg_node)
        region_map[reg_clean]["children"].append({
            "name": ht.replace("_", " ").title(),
            "value": cnt
        })
        
    return tree

def get_calendar_heatmap_data() -> List[List[Any]]:
    """Returns [date_str, count] for calendar heatmap over the last 90 days."""
    conn = get_db_connection()
    cursor = conn.cursor()
    start_d = (datetime.now(timezone.utc) - timedelta(days=90)).strftime("%Y-%m-%d")
    cursor.execute("""
        SELECT SUBSTR(timestamp_utc, 1, 10) as d, COUNT(*) 
        FROM hazards 
        WHERE timestamp_utc >= ? 
        GROUP BY d 
        ORDER BY d ASC;
    """, (start_d,))
    rows = cursor.fetchall()
    conn.close()
    return [[r[0], r[1]] for r in rows]
