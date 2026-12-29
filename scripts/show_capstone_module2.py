import sys
from pathlib import Path
import pandas as pd
import sqlite3

# Add root to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_db_connection
from backend.app.ingestion.normalizer import normalize_records

def print_separator(title):
    print("\n" + "=" * 80)
    print(f" {title.upper()} ")
    print("=" * 80)

def main():
    # -------------------------------------------------------------
    # 1. BEFORE AND AFTER CLEANING: RAW VS. CLEANED DATAFRAME
    # -------------------------------------------------------------
    print_separator("Module 2.1: Before & After Cleaning Comparison")
    
    raw_sample = [
        {"event_id": "usgs_001", "lat": 34.05, "lon": -118.25, "magnitude_or_value": 4.5, "unit": "mag", "timestamp_utc": 1732454400000, "title": "M 4.5 - Los Angeles", "region": None},
        {"event_id": "usgs_001", "lat": 34.05, "lon": -118.25, "magnitude_or_value": 4.5, "unit": "mag", "timestamp_utc": 1732454400000, "title": "M 4.5 - Los Angeles", "region": None}, # Duplicate!
        {"event_id": "meteo_002", "lat": "19.07", "lon": None, "magnitude_or_value": None, "unit": None, "timestamp_utc": "2026-11-24 14:00:00", "title": None, "region": "Asia"}, # Nulls!
        {"event_id": "eonet_003", "lat": -8.53, "lon": 122.76, "magnitude_or_value": 75.0, "unit": "alert", "timestamp_utc": "2026-11-24T08:30:00Z", "title": "Volcanic Eruption", "region": None}
    ]
    
    print("\n>>> RAW DATAFRAME (Contains Duplicates, Nulls, Raw Epoch Timestamps):")
    df_raw = pd.DataFrame(raw_sample)
    print(df_raw[["event_id", "lat", "lon", "magnitude_or_value", "unit", "timestamp_utc", "region"]])

    cleaned_records, dups, nulls = normalize_records(raw_sample, "TEST_FEED")
    df_cleaned = pd.DataFrame(cleaned_records)
    print(f"\n>>> CLEANED DATAFRAME (Deduplicated: -{dups}, Nulls Imputed: {nulls}, UTC Standardized):")
    print(df_cleaned[["event_id", "lat", "lon", "magnitude_or_value", "unit", "timestamp_utc", "region"]])

    # -------------------------------------------------------------
    # 2. UNIFIED SCHEMA STRUCTURE
    # -------------------------------------------------------------
    print_separator("Module 2.2: Unified Schema (PRAGMA table_info)")
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("PRAGMA table_info(hazards);")
    schema_cols = cursor.fetchall()
    print(f"{'cid':<4} | {'Column Name':<20} | {'Type':<12} | {'NotNull':<8} | {'PrimaryKey':<10}")
    print("-" * 65)
    for col in schema_cols:
        print(f"{col['cid']:<4} | {col['name']:<20} | {col['type']:<12} | {col['notnull']:<8} | {col['pk']:<10}")

    # -------------------------------------------------------------
    # 3. ROW COUNTS PER HAZARD TYPE
    # -------------------------------------------------------------
    print_separator("Module 2.3: SQL Query - Row Counts by Hazard Type")
    query = """
    SELECT 
        hazard_type, 
        COUNT(*) as total_events,
        ROUND(AVG(severity_score), 1) as avg_severity,
        ROUND(MAX(severity_score), 1) as max_severity
    FROM hazards 
    GROUP BY hazard_type 
    ORDER BY total_events DESC;
    """
    cursor.execute(query)
    rows = cursor.fetchall()
    print(f"{'Hazard Type':<20} | {'Total Records':<14} | {'Avg Severity':<14} | {'Max Severity':<14}")
    print("-" * 70)
    total_all = 0
    for r in rows:
        total_all += r['total_events']
        print(f"{r['hazard_type']:<20} | {r['total_events']:<14} | {r['avg_severity']:<14} | {r['max_severity']:<14}")
    print("-" * 70)
    print(f"{'TOTAL HAZARDS':<20} | {total_all:<14}")

    # -------------------------------------------------------------
    # 4. SEVERITY CLASSIFICATION TABLE SAMPLE
    # -------------------------------------------------------------
    print_separator("Module 3.1: Severity Classification Sample")
    cursor.execute("""
    SELECT hazard_type, title, severity_score, severity_level, magnitude_or_value, unit, region
    FROM hazards
    ORDER BY severity_score DESC
    LIMIT 10;
    """)
    top_sev = cursor.fetchall()
    print(f"{'Hazard':<14} | {'Severity':<8} | {'Level':<10} | {'Value':<12} | {'Title':<35}")
    print("-" * 85)
    for s in top_sev:
        print(f"{s['hazard_type']:<14} | {s['severity_score']:<8.1f} | {s['severity_level']:<10} | {s['magnitude_or_value']:<5.1f} {s['unit']:<6} | {s['title'][:35]:<35}")

    conn.close()
    print("\n" + "=" * 80 + "\n")

if __name__ == "__main__":
    main()
