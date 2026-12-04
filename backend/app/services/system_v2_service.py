import json
import csv
import io
import logging
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
import pandas as pd
import numpy as np

from backend.app.database import get_db_connection
from backend.app.services.cache import get_cache_stats, clear_api_cache

logger = logging.getLogger("earthwatch.system_v2")


def get_dhv_pipeline_summary(
    region: Optional[str] = None,
    hazard_type: Optional[str] = None,
    min_severity: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Produces academic Data Handling & Visualization audit statistics directly from SQLite hazards
    and data_quality_logs: raw vs cleaned counts, null imputation, duplicate removal,
    summary statistics (mean, median, std, Q1, Q3, min, max), histogram bins, and box plots.
    """
    conn = get_db_connection()
    try:
        query = "SELECT * FROM hazards WHERE 1=1"
        params: list = []
        if region and region not in ("All", "Global"):
            query += " AND region = ?"
            params.append(region)
        if hazard_type and hazard_type != "all":
            query += " AND hazard_type = ?"
            params.append(hazard_type)
        if min_severity is not None and min_severity > 0:
            query += " AND severity_score >= ?"
            params.append(min_severity)

        df = pd.read_sql_query(query, conn, params=params)
        dq_df = pd.read_sql_query("SELECT * FROM data_quality_logs ORDER BY id DESC LIMIT 200;", conn)
    finally:
        conn.close()

    # Aggregate ETL quality metrics
    total_ingested_logged = int(dq_df["records_ingested"].sum()) if not dq_df.empty else 0
    total_dups_removed = int(dq_df["duplicates_removed"].sum()) if not dq_df.empty else 0
    total_nulls_handled = int(dq_df["nulls_handled"].sum()) if not dq_df.empty else 0
    avg_latency_ms = round(float(dq_df["latency_ms"].mean()), 1) if not dq_df.empty else 0.0

    # Summary statistics & Box Plot stats for severity_score across hazard types
    boxplots = []
    stat_summaries = []
    if not df.empty:
        for ht, grp in df.groupby("hazard_type"):
            vals = grp["severity_score"].dropna().astype(float).values
            if len(vals) == 0:
                continue
            q1, med, q3 = np.percentile(vals, [25, 50, 75])
            boxplots.append({
                "hazard_type": ht,
                "stats": [round(float(vals.min()), 1), round(float(q1), 1), round(float(med), 1), round(float(q3), 1), round(float(vals.max()), 1)],
            })
            stat_summaries.append({
                "hazard_type": ht,
                "count": int(len(vals)),
                "mean": round(float(np.mean(vals)), 2),
                "median": round(float(med), 2),
                "std": round(float(np.std(vals)), 2),
                "min": round(float(vals.min()), 1),
                "max": round(float(vals.max()), 1),
            })

    # Histogram of severity scores (10-point bins 0..100)
    hist_bins = [f"{b}-{b+10}" for b in range(0, 100, 10)]
    hist_counts = [0] * 10
    if not df.empty:
        counts, _ = np.histogram(df["severity_score"].clip(0, 99.99), bins=np.arange(0, 101, 10))
        hist_counts = [int(c) for c in counts]

    # Sample cleaned records for transparency table
    sample_records = []
    if not df.empty:
        for _, r in df.sort_values("timestamp_utc", ascending=False).head(12).iterrows():
            sample_records.append({
                "event_id": r["event_id"],
                "hazard_type": r["hazard_type"],
                "title": r["title"],
                "lat": round(float(r["lat"]), 4),
                "lon": round(float(r["lon"]), 4),
                "magnitude_or_value": r["magnitude_or_value"],
                "unit": r["unit"],
                "severity_score": r["severity_score"],
                "severity_level": r["severity_level"],
                "timestamp_utc": r["timestamp_utc"],
                "source": r["source"],
                "region": r["region"],
            })

    return {
        "record_count": int(len(df)),
        "etl_audit": {
            "logged_ingested_total": total_ingested_logged,
            "duplicates_removed": total_dups_removed,
            "nulls_imputed": total_nulls_handled,
            "avg_api_latency_ms": avg_latency_ms,
            "cache_stats": get_cache_stats(),
        },
        "severity_histogram": {"bins": hist_bins, "counts": hist_counts},
        "severity_boxplots": boxplots,
        "statistical_summaries": stat_summaries,
        "sample_cleaned_records": sample_records,
        "dq_logs_recent": dq_df.head(20).to_dict(orient="records") if not dq_df.empty else [],
    }


def list_alert_rules() -> List[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM alert_rules ORDER BY id DESC;")
        rows = [dict(r) for r in cur.fetchall()]
        if not rows:
            # Seed sensible initial monitoring rules (evaluated against real events only)
            defaults = [
                ("Significant Earthquake Watch (M ≥ 5.5)", "earthquake", "magnitude_or_value", ">=", 5.5, "All"),
                ("Extreme Severe Storm / Cyclone (Score ≥ 75)", "cyclone", "severity_score", ">=", 75.0, "All"),
                ("High-Intensity Wildfire FRP (≥ 150 MW)", "wildfire", "magnitude_or_value", ">=", 150.0, "All"),
                ("Hazardous Air Quality (US AQI ≥ 200)", "air_quality", "magnitude_or_value", ">=", 200.0, "All"),
            ]
            now = datetime.now(timezone.utc).isoformat()
            for name, ht, metric, op, thresh, reg in defaults:
                cur.execute(
                    "INSERT INTO alert_rules (name, hazard_type, metric, operator, threshold, region, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?);",
                    (name, ht, metric, op, thresh, reg, now),
                )
            conn.commit()
            cur.execute("SELECT * FROM alert_rules ORDER BY id DESC;")
            rows = [dict(r) for r in cur.fetchall()]
        return rows
    finally:
        conn.close()


def create_alert_rule(name: str, hazard_type: str, metric: str, operator: str, threshold: float, region: str = "All") -> Dict[str, Any]:
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        now = datetime.now(timezone.utc).isoformat()
        cur.execute(
            "INSERT INTO alert_rules (name, hazard_type, metric, operator, threshold, region, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?);",
            (name, hazard_type, metric, operator, threshold, region, now),
        )
        conn.commit()
        new_id = cur.lastrowid
        cur.execute("SELECT * FROM alert_rules WHERE id = ?;", (new_id,))
        return dict(cur.fetchone())
    finally:
        conn.close()


def delete_alert_rule(rule_id: int) -> bool:
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM alert_rules WHERE id = ?;", (rule_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def evaluate_alert_rules() -> Dict[str, Any]:
    """Evaluates user-configured alert rules strictly against real ingested events in SQLite."""
    rules = [r for r in list_alert_rules() if r["enabled"] == 1]
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM hazards ORDER BY timestamp_utc DESC LIMIT 1500;")
        events = [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()

    triggered = []
    for rule in rules:
        for ev in events:
            if rule["hazard_type"] != "all" and ev["hazard_type"] != rule["hazard_type"]:
                continue
            if rule["region"] != "All" and ev["region"] != rule["region"]:
                continue
            val = float(ev.get(rule["metric"]) or 0.0)
            thresh = float(rule["threshold"])
            hit = (val >= thresh) if rule["operator"] == ">=" else (val > thresh) if rule["operator"] == ">" else (val <= thresh)
            if hit:
                triggered.append({
                    "rule_id": rule["id"],
                    "rule_name": rule["name"],
                    "threshold": f"{rule['metric']} {rule['operator']} {thresh}",
                    "event": ev,
                })
    return {
        "rules_count": len(rules),
        "triggered_count": len(triggered),
        "triggered": triggered[:100],
        "evaluated_at_utc": datetime.now(timezone.utc).isoformat(),
    }


def generate_environmental_report(
    report_type: str,
    region: Optional[str] = None,
    hazard_type: Optional[str] = None,
    days: int = 7,
) -> Dict[str, Any]:
    conn = get_db_connection()
    try:
        query = "SELECT * FROM hazards WHERE 1=1"
        params: list = []
        if region and region not in ("All", "Global"):
            query += " AND region = ?"
            params.append(region)
        if hazard_type and hazard_type != "all":
            query += " AND hazard_type = ?"
            params.append(hazard_type)
        query += " ORDER BY timestamp_utc DESC LIMIT 500;"
        rows = [dict(r) for r in conn.execute(query, params).fetchall()]

        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO report_history (report_type, scope_label, format, generated_at_utc, record_count) VALUES (?, ?, ?, ?, ?);",
            (report_type, region or "Global", "JSON/CSV/PDF", now, len(rows)),
        )
        conn.commit()
    finally:
        conn.close()

    by_type: Dict[str, int] = {}
    by_sev: Dict[str, int] = {}
    for r in rows:
        by_type[r["hazard_type"]] = by_type.get(r["hazard_type"], 0) + 1
        by_sev[r["severity_level"]] = by_sev.get(r["severity_level"], 0) + 1

    return {
        "report_type": report_type,
        "scope": region or "Global",
        "window_days": days,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "total_records": len(rows),
        "summary_by_type": by_type,
        "summary_by_severity": by_sev,
        "records": rows,
        "sources": sorted(list({r["source"] for r in rows})),
    }
