import asyncio
import sys
import time
from pathlib import Path

# Add project root to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from backend.app.database import init_db, upsert_hazards
from backend.app.ingestion.usgs import fetch_usgs_earthquakes
from backend.app.ingestion.firms import fetch_firms_wildfires
from backend.app.ingestion.eonet import fetch_eonet_events
from backend.app.ingestion.gdacs import fetch_gdacs_alerts
from backend.app.ingestion.open_meteo_weather import fetch_weather_and_monsoon
from backend.app.ingestion.open_meteo_flood import fetch_flood_discharge
from backend.app.ingestion.open_meteo_aq import fetch_air_quality

async def run_api_tests():
    print("=" * 75, flush=True)
    print("EARTHWATCH GLOBAL HAZARD INGESTION SUITE - LIVE API HEALTH CHECK", flush=True)
    print("=" * 75, flush=True)
    
    init_db()
    total_records = 0
    
    tests = [
        ("1. USGS Earthquakes", fetch_usgs_earthquakes),
        ("2. NASA FIRMS Wildfires", fetch_firms_wildfires),
        ("3. NASA EONET v3 Natural Events", fetch_eonet_events),
        ("4. GDACS Disaster Alerts", fetch_gdacs_alerts),
        ("5. Open-Meteo Weather / Derived Monsoon", fetch_weather_and_monsoon),
        ("6. Open-Meteo Global River Floods", fetch_flood_discharge),
        ("7. Open-Meteo Air Quality & Smoke", fetch_air_quality),
    ]
    
    results = []
    
    for name, fetch_fn in tests:
        print(f"\n[TESTING] {name}...", flush=True)
        try:
            records, status, latency_ms, dups, nulls = await fetch_fn()
            count = len(records)
            total_records += count
            upserted = upsert_hazards(records)
            results.append({
                "source": name,
                "status": status,
                "records": count,
                "upserted": upserted,
                "latency_ms": latency_ms,
                "dups_removed": dups,
                "nulls_handled": nulls
            })
            print(f"  -> Status: {status.upper()} | Records: {count} | Latency: {latency_ms:.1f}ms | Dups: {dups} | Nulls: {nulls}", flush=True)
            if records:
                sample = records[0]
                print(f"  -> Sample: [{sample.get('hazard_type')}] {sample.get('title')} (Severity: {sample.get('severity_score')} - {sample.get('severity_level')})", flush=True)
        except Exception as e:
            print(f"  -> FAILED with error: {e}", flush=True)
            results.append({
                "source": name,
                "status": "FAILED",
                "records": 0,
                "upserted": 0,
                "latency_ms": 0.0,
                "dups_removed": 0,
                "nulls_handled": 0
            })
            
    print("\n" + "=" * 75)
    print("SUMMARY RESULTS TABLE")
    print("=" * 75)
    print(f"{'Source / API':<36} | {'Status':<10} | {'Records':<8} | {'Latency':<9} | {'Dups':<6}")
    print("-" * 75)
    for r in results:
        print(f"{r['source']:<36} | {r['status']:<10} | {r['records']:<8} | {r['latency_ms']:>6.1f}ms | {r['dups_removed']:<6}")
    print("-" * 75)
    print(f"TOTAL INGESTED ACTIVE HAZARDS: {total_records}")
    print("=" * 75)

if __name__ == "__main__":
    asyncio.run(run_api_tests())
