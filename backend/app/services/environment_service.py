import logging
import asyncio
import math
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional
import pandas as pd
import numpy as np

from backend.app.database import get_db_connection
from backend.app.ingestion.client import fetch_with_retry
from backend.app.services.cache import get_cached, set_cached
from backend.app.ingestion.open_meteo_flood import RIVER_BASINS, FLOOD_API_URL

logger = logging.getLogger("earthwatch.environment")

OPEN_METEO_ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"
OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast"
EONET_STORMS_URL = "https://eonet.gsfc.nasa.gov/api/v3/events?category=severeStorms&status=all&limit=40"
NHC_CURRENT_URL = "https://www.nhc.noaa.gov/CurrentStorms.json"


def assign_ocean_basin(lat: float, lon: float) -> str:
    if 5.0 <= lat <= 25.0 and 78.0 <= lon <= 100.0:
        return "Bay of Bengal"
    if 5.0 <= lat <= 26.0 and 48.0 <= lon < 78.0:
        return "Arabian Sea"
    if -45.0 <= lat < 30.0 and 20.0 <= lon <= 120.0:
        return "Indian Ocean"
    if -60.0 <= lat <= 65.0 and (-100.0 <= lon <= 20.0):
        return "Atlantic Ocean"
    return "Pacific Ocean"


async def get_climate_trends(
    lat: float,
    lon: float,
    start_year: int = 1985,
    end_year: Optional[int] = None,
) -> Dict[str, Any]:
    now_date = datetime.now(timezone.utc).date()
    max_end = now_date - timedelta(days=5)
    target_end_year = min(end_year or max_end.year, max_end.year)
    start_year = max(1950, min(start_year, target_end_year - 1))

    start_str = f"{start_year}-01-01"
    end_str = max_end.isoformat() if target_end_year == max_end.year else f"{target_end_year}-12-31"

    r_lat, r_lon = round(lat, 2), round(lon, 2)
    cache_key = f"climate_era5:{r_lat}:{r_lon}:{start_str}:{end_str}"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True, "is_stale": False}

    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": start_str,
        "end_date": end_str,
        "daily": "temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum",
        "timezone": "UTC",
    }

    res = await fetch_with_retry(OPEN_METEO_ARCHIVE, params=params, timeout_seconds=30.0)
    if not res or res.status_code != 200:
        stale = get_cached(cache_key, allow_stale=True)
        if stale:
            return {**stale["payload"], "cached": True, "is_stale": True}
        raise RuntimeError("Open-Meteo ERA5 Historical Archive unavailable.")

    data = res.json()
    d = data.get("daily") or {}
    df = pd.DataFrame({
        "date": pd.to_datetime(d.get("time") or []),
        "tmean": pd.to_numeric(d.get("temperature_2m_mean"), errors="coerce"),
        "tmax": pd.to_numeric(d.get("temperature_2m_max"), errors="coerce"),
        "tmin": pd.to_numeric(d.get("temperature_2m_min"), errors="coerce"),
        "precip": pd.to_numeric(d.get("precipitation_sum"), errors="coerce"),
    })
    df = df.dropna(subset=["date"])
    if df.empty:
        raise RuntimeError("No historical climate records returned for coordinates.")

    df["year"] = df["date"].dt.year
    df["month"] = df["date"].dt.month

    # Baseline 1991-2020 (or all available years if outside)
    base_df = df[(df["year"] >= 1991) & (df["year"] <= 2020)]
    if base_df.empty:
        base_df = df
    baseline_temp = float(base_df["tmean"].mean())
    baseline_annual_precip = float(base_df.groupby("year")["precip"].sum().mean())

    # Heatwave threshold: 90th percentile of daily tmax in baseline
    heat_thresh = float(base_df["tmax"].quantile(0.90))
    cold_thresh = float(base_df["tmin"].quantile(0.10))

    annual_rows = []
    for yr, grp in df.groupby("year"):
        if len(grp) < 250 and yr != target_end_year:
            continue
        tmean = float(grp["tmean"].mean())
        tmax = float(grp["tmax"].max())
        tmin = float(grp["tmin"].min())
        psum = float(grp["precip"].sum())
        heat_days = int((grp["tmax"] >= heat_thresh).sum())
        cold_days = int((grp["tmin"] <= cold_thresh).sum())
        dry_days = int((grp["precip"] < 1.0).sum())
        annual_rows.append({
            "year": int(yr),
            "temp_mean_c": round(tmean, 2),
            "temp_max_c": round(tmax, 2),
            "temp_min_c": round(tmin, 2),
            "temp_anomaly_c": round(tmean - baseline_temp, 2),
            "precip_total_mm": round(psum, 1),
            "precip_anomaly_mm": round(psum - baseline_annual_precip, 1),
            "heatwave_days": heat_days,
            "coldwave_days": cold_days,
            "dry_days": dry_days,
            "days_count": int(len(grp)),
        })

    # Linear warming trend (°C per decade) using complete years
    full_years = [r for r in annual_rows if r["days_count"] >= 350]
    warming_per_decade = 0.0
    if len(full_years) >= 3:
        xs = np.array([r["year"] for r in full_years], dtype=float)
        ys = np.array([r["temp_mean_c"] for r in full_years], dtype=float)
        slope, _ = np.polyfit(xs, ys, 1)
        warming_per_decade = round(float(slope * 10.0), 3)

    # Monthly climatology vs latest full year
    latest_full_yr = full_years[-1]["year"] if full_years else annual_rows[-1]["year"]
    latest_df = df[df["year"] == latest_full_yr]
    monthly_comp = []
    month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    for m in range(1, 13):
        bm = base_df[base_df["month"] == m]
        lm = latest_df[latest_df["month"] == m]
        monthly_comp.append({
            "month": month_names[m - 1],
            "baseline_temp_c": round(float(bm["tmean"].mean()), 2) if not bm.empty else None,
            "latest_temp_c": round(float(lm["tmean"].mean()), 2) if not lm.empty else None,
            "baseline_precip_mm": round(float(bm.groupby("year")["precip"].sum().mean()), 1) if not bm.empty else None,
            "latest_precip_mm": round(float(lm["precip"].sum()), 1) if not lm.empty else None,
        })

    payload = {
        "latitude": data.get("latitude", lat),
        "longitude": data.get("longitude", lon),
        "start_date": start_str,
        "end_date": end_str,
        "baseline_period": "1991-2020" if not df[(df["year"] >= 1991) & (df["year"] <= 2020)].empty else f"{start_year}-{target_end_year}",
        "baseline_mean_temp_c": round(baseline_temp, 2),
        "baseline_annual_precip_mm": round(baseline_annual_precip, 1),
        "warming_rate_c_per_decade": warming_per_decade,
        "heatwave_threshold_c": round(heat_thresh, 1),
        "coldwave_threshold_c": round(cold_thresh, 1),
        "latest_full_year": latest_full_yr,
        "annual": annual_rows,
        "monthly_comparison": monthly_comp,
        "provider": "Open-Meteo Historical Weather API (ECMWF ERA5 Reanalysis)",
        "data_type": "Historical Climate Reanalysis (ERA5)",
        "methodology_note": "Anomalies computed against local 1991-2020 ERA5 climatology. Heatwave/cold-wave day counts use 90th/10th percentile daily thresholds.",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    set_cached(cache_key, "OPEN_METEO_ERA5", payload, ttl_seconds=86400 * 3, data_type="Historical Climate Reanalysis")
    return {**payload, "cached": False, "is_stale": False}


async def get_global_climate_benchmarks() -> Dict[str, Any]:
    """Compares recent multi-year warming anomalies across 8 global climate benchmark cities."""
    cache_key = "climate_global_benchmarks_v1"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True}

    stations = [
        {"name": "Reykjavik (Arctic)", "region": "Europe/Arctic", "lat": 64.15, "lon": -21.94},
        {"name": "Berlin (Temperate)", "region": "Europe", "lat": 52.52, "lon": 13.40},
        {"name": "Chennai (Tropical)", "region": "Asia", "lat": 13.08, "lon": 80.27},
        {"name": "Tokyo (East Asia)", "region": "Asia", "lat": 35.68, "lon": 139.65},
        {"name": "New York (N. America)", "region": "North America", "lat": 40.71, "lon": -74.01},
        {"name": "Manaus (Amazon)", "region": "South America", "lat": -3.12, "lon": -60.02},
        {"name": "Nairobi (East Africa)", "region": "Africa", "lat": -1.29, "lon": 36.82},
        {"name": "Sydney (Oceania)", "region": "Oceania", "lat": -33.87, "lon": 151.21},
    ]

    async def load_station(st):
        try:
            res = await get_climate_trends(st["lat"], st["lon"], start_year=1991)
            return {
                "name": st["name"],
                "region": st["region"],
                "baseline_temp_c": res["baseline_mean_temp_c"],
                "warming_rate_c_per_decade": res["warming_rate_c_per_decade"],
                "annual": res["annual"],
            }
        except Exception as e:
            logger.warning("Benchmark %s failed: %s", st["name"], e)
            return None

    results = await asyncio.gather(*(load_station(s) for s in stations))
    valid = [r for r in results if r is not None]
    payload = {
        "stations": valid,
        "provider": "Open-Meteo ERA5 Reanalysis",
        "data_type": "Historical Climate Reanalysis",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    if valid:
        set_cached(cache_key, "OPEN_METEO_ERA5", payload, ttl_seconds=86400 * 3, data_type="Historical Climate Reanalysis")
    return {**payload, "cached": False}


async def get_flood_and_river_detail(lat: float, lon: float) -> Dict[str, Any]:
    r_lat, r_lon = round(lat, 2), round(lon, 2)
    cache_key = f"env_flood:{r_lat}:{r_lon}"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True}

    params = {
        "latitude": lat,
        "longitude": lon,
        "daily": "river_discharge,river_discharge_mean,river_discharge_median,river_discharge_max,river_discharge_p25,river_discharge_p75",
        "past_days": 30,
        "forecast_days": 14,
    }
    res = await fetch_with_retry(FLOOD_API_URL, params=params, timeout_seconds=15.0)
    if not res or res.status_code != 200:
        raise RuntimeError("Open-Meteo GloFAS Flood API unavailable.")

    d = res.json().get("daily") or {}
    dates = d.get("time") or []
    series = []
    for i, dt_str in enumerate(dates):
        series.append({
            "date": dt_str,
            "discharge_m3_s": (d.get("river_discharge") or [None])[i],
            "mean_m3_s": (d.get("river_discharge_mean") or [None])[i],
            "median_m3_s": (d.get("river_discharge_median") or [None])[i],
            "max_m3_s": (d.get("river_discharge_max") or [None])[i],
            "p25_m3_s": (d.get("river_discharge_p25") or [None])[i],
            "p75_m3_s": (d.get("river_discharge_p75") or [None])[i],
        })

    # Also probe major river basins snapshot in batch
    lats = ",".join(str(b["lat"]) for b in RIVER_BASINS)
    lons = ",".join(str(b["lon"]) for b in RIVER_BASINS)
    b_res = await fetch_with_retry(
        FLOOD_API_URL,
        params={"latitude": lats, "longitude": lons, "daily": "river_discharge,river_discharge_max", "forecast_days": 3},
        timeout_seconds=15.0,
    )
    basins_out = []
    if b_res and b_res.status_code == 200:
        b_json = b_res.json()
        if not isinstance(b_json, list):
            b_json = [b_json]
        for b, bj in zip(RIVER_BASINS, b_json):
            bd = bj.get("daily") or {}
            q_now = (bd.get("river_discharge") or [0])[0] or 0.0
            q_max = max([x for x in (bd.get("river_discharge_max") or [0]) if x is not None] or [0.0])
            ratio = round((q_now / b["high_threshold"]) * 100.0, 1) if b["high_threshold"] else 0.0
            basins_out.append({
                **b,
                "current_discharge_m3_s": round(float(q_now), 1),
                "forecast_3d_max_m3_s": round(float(q_max), 1),
                "threshold_pct": ratio,
            })

    # Active flood alerts from SQLite
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM hazards WHERE hazard_type = 'flood' ORDER BY severity_score DESC LIMIT 25;")
        active_floods = [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()

    payload = {
        "latitude": lat,
        "longitude": lon,
        "series": series,
        "major_basins": basins_out,
        "active_flood_alerts": active_floods,
        "provider": "Open-Meteo Flood API (Copernicus GloFAS v4) + GDACS/EONET",
        "data_type": "Hydrological Model Output & Forecast (GloFAS 5km grid)",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    set_cached(cache_key, "OPEN_METEO_FLOOD", payload, ttl_seconds=1800, data_type=payload["data_type"])
    return {**payload, "cached": False}


async def get_drought_and_vegetation(lat: float, lon: float) -> Dict[str, Any]:
    r_lat, r_lon = round(lat, 2), round(lon, 2)
    cache_key = f"env_drought:{r_lat}:{r_lon}"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True}

    now_d = datetime.now(timezone.utc).date()
    hist_end = (now_d - timedelta(days=5)).isoformat()
    hist_start = (now_d - timedelta(days=95)).isoformat()

    fc_task = fetch_with_retry(
        OPEN_METEO_FORECAST,
        params={
            "latitude": lat,
            "longitude": lon,
            "hourly": "soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_moisture_27_to_81cm,soil_temperature_0cm",
            "daily": "et0_fao_evapotranspiration,precipitation_sum,temperature_2m_max",
            "past_days": 14,
            "forecast_days": 7,
            "timezone": "auto",
        },
        timeout_seconds=15.0,
    )
    hist_task = fetch_with_retry(
        OPEN_METEO_ARCHIVE,
        params={
            "latitude": lat,
            "longitude": lon,
            "start_date": hist_start,
            "end_date": hist_end,
            "daily": "precipitation_sum,et0_fao_evapotranspiration,soil_moisture_0_to_7cm_mean,soil_moisture_7_to_28cm_mean",
            "timezone": "UTC",
        },
        timeout_seconds=15.0,
    )

    fc_res, hist_res = await asyncio.gather(fc_task, hist_task)

    soil_profile = {}
    daily_evap = []
    if fc_res and fc_res.status_code == 200:
        fc = fc_res.json()
        fh = fc.get("hourly") or {}
        times = fh.get("time") or []
        idx = min(len(times) - 1, 14 * 24) if times else 0
        soil_profile = {
            "0_to_1cm_m3_m3": (fh.get("soil_moisture_0_to_1cm") or [None])[idx] if times else None,
            "1_to_3cm_m3_m3": (fh.get("soil_moisture_1_to_3cm") or [None])[idx] if times else None,
            "3_to_9cm_m3_m3": (fh.get("soil_moisture_3_to_9cm") or [None])[idx] if times else None,
            "9_to_27cm_m3_m3": (fh.get("soil_moisture_9_to_27cm") or [None])[idx] if times else None,
            "27_to_81cm_m3_m3": (fh.get("soil_moisture_27_to_81cm") or [None])[idx] if times else None,
            "soil_temp_0cm_c": (fh.get("soil_temperature_0cm") or [None])[idx] if times else None,
        }
        fd = fc.get("daily") or {}
        for i, dt_str in enumerate(fd.get("time") or []):
            daily_evap.append({
                "date": dt_str,
                "et0_mm": (fd.get("et0_fao_evapotranspiration") or [None])[i],
                "precip_mm": (fd.get("precipitation_sum") or [None])[i],
                "temp_max_c": (fd.get("temperature_2m_max") or [None])[i],
            })

    hist_90d = []
    total_90d_rain = 0.0
    total_90d_et0 = 0.0
    if hist_res and hist_res.status_code == 200:
        hd = hist_res.json().get("daily") or {}
        for i, dt_str in enumerate(hd.get("time") or []):
            p = (hd.get("precipitation_sum") or [0])[i] or 0.0
            et = (hd.get("et0_fao_evapotranspiration") or [0])[i] or 0.0
            sm_top = (hd.get("soil_moisture_0_to_7cm_mean") or [None])[i]
            sm_root = (hd.get("soil_moisture_7_to_28cm_mean") or [None])[i]
            total_90d_rain += p
            total_90d_et0 += et
            hist_90d.append({
                "date": dt_str,
                "precip_mm": round(p, 2),
                "et0_mm": round(et, 2),
                "water_balance_mm": round(p - et, 2),
                "soil_moisture_0_7cm": sm_top,
                "soil_moisture_7_28cm": sm_root,
            })

    water_deficit = round(total_90d_rain - total_90d_et0, 1)
    # Derived Drought Water-Balance Indicator (clearly labeled as derived)
    if water_deficit < -250:
        drought_class = "Severe Moisture Deficit"
    elif water_deficit < -120:
        drought_class = "Moderate Moisture Deficit"
    elif water_deficit < -20:
        drought_class = "Mild Deficit"
    else:
        drought_class = "Moisture Surplus / Normal"

    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM hazards WHERE hazard_type = 'drought' ORDER BY severity_score DESC LIMIT 20;")
        drought_alerts = [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()

    payload = {
        "latitude": lat,
        "longitude": lon,
        "soil_profile": soil_profile,
        "daily_water_balance": daily_evap,
        "history_90d": hist_90d,
        "summary_90d": {
            "total_precip_mm": round(total_90d_rain, 1),
            "total_et0_mm": round(total_90d_et0, 1),
            "net_water_balance_mm": water_deficit,
            "derived_status": drought_class,
        },
        "active_drought_alerts": drought_alerts,
        "provider": "Open-Meteo Land Surface Model + ERA5 Reanalysis + GDACS",
        "data_type": "Model Reanalysis & Derived Water-Balance Indicator (P - ET0)",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    set_cached(cache_key, "OPEN_METEO_DROUGHT", payload, ttl_seconds=3600, data_type=payload["data_type"])
    return {**payload, "cached": False}


async def get_cyclones_and_storms() -> Dict[str, Any]:
    """
    Aggregates real tropical cyclones & severe storms from SQLite (GDACS/EONET/Open-Meteo),
    NASA EONET v3 chronological storm tracks, and NOAA NHC CurrentStorms.json.
    """
    cache_key = "env_cyclones_live"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True}

    eonet_task = fetch_with_retry(EONET_STORMS_URL, timeout_seconds=15.0, retries=2)
    nhc_task = fetch_with_retry(NHC_CURRENT_URL, timeout_seconds=10.0, retries=1)
    eonet_res, nhc_res = await asyncio.gather(eonet_task, nhc_task, return_exceptions=True)

    storms_with_tracks = []
    if hasattr(eonet_res, "status_code") and eonet_res.status_code == 200:
        for ev in eonet_res.json().get("events", []):
            geoms = ev.get("geometry") or []
            track = []
            for g in geoms:
                coords = g.get("coordinates") or []
                if len(coords) >= 2 and isinstance(coords[0], (int, float)):
                    mag_vals = g.get("magnitudeValue")
                    track.append({
                        "lon": float(coords[0]),
                        "lat": float(coords[1]),
                        "date": g.get("date"),
                        "wind_kt": mag_vals if g.get("magnitudeUnit") == "kts" else None,
                    })
            if track:
                latest = track[-1]
                basin = assign_ocean_basin(latest["lat"], latest["lon"])
                storms_with_tracks.append({
                    "id": ev.get("id"),
                    "title": ev.get("title"),
                    "source": "NASA EONET v3",
                    "basin": basin,
                    "status": "Closed / Historical" if ev.get("closed") else "Active",
                    "latest_lat": latest["lat"],
                    "latest_lon": latest["lon"],
                    "latest_date": latest["date"],
                    "max_wind_kt": max([p["wind_kt"] for p in track if p["wind_kt"] is not None] or [0]) or None,
                    "track": track,
                })

    nhc_active = []
    if hasattr(nhc_res, "status_code") and nhc_res.status_code == 200:
        try:
            nhc_data = nhc_res.json()
            for st in nhc_data.get("activeStorms") or []:
                nhc_active.append(st)
        except Exception:
            pass

    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("""
            SELECT * FROM hazards
            WHERE hazard_type IN ('cyclone', 'severe_storm')
            ORDER BY timestamp_utc DESC LIMIT 100;
        """)
        db_storms = []
        for r in cur.fetchall():
            d = dict(r)
            d["basin"] = assign_ocean_basin(d["lat"], d["lon"])
            db_storms.append(d)
    finally:
        conn.close()

    payload = {
        "eonet_tracked_storms": storms_with_tracks,
        "nhc_active_storms": nhc_active,
        "db_storm_events": db_storms,
        "basins": ["Bay of Bengal", "Arabian Sea", "Indian Ocean", "Pacific Ocean", "Atlantic Ocean"],
        "provider": "NASA EONET v3 + GDACS + NOAA NHC + Open-Meteo",
        "data_type": "Official Agency Bulletins & Satellite-Derived Storm Tracks",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    set_cached(cache_key, "CYCLONE_MONITOR", payload, ttl_seconds=900, data_type=payload["data_type"])
    return {**payload, "cached": False}


def get_satellite_layers_catalog() -> Dict[str, Any]:
    """Returns verified NASA GIBS WMTS/XYZ layer templates for real satellite imagery."""
    today = datetime.now(timezone.utc).date()
    default_date = (today - timedelta(days=1)).isoformat()
    layers = [
        {
            "id": "MODIS_Terra_CorrectedReflectance_TrueColor",
            "name": "MODIS Terra True Color (Clouds & Surface)",
            "category": "Cloud & Optical",
            "max_zoom": 9,
            "tile_matrix": "GoogleMapsCompatible_Level9",
            "ext": "jpg",
            "description": "Near-real-time natural color satellite reflectance showing cloud systems, cyclones, dust, and land cover.",
        },
        {
            "id": "VIIRS_SNPP_CorrectedReflectance_TrueColor",
            "name": "VIIRS Suomi-NPP True Color (High-Res)",
            "category": "Cloud & Optical",
            "max_zoom": 9,
            "tile_matrix": "GoogleMapsCompatible_Level9",
            "ext": "jpg",
            "description": "High-resolution 375m/750m visible imagery from NOAA/NASA Suomi-NPP VIIRS.",
        },
        {
            "id": "MODIS_Combined_Thermal_Anomalies_All",
            "name": "MODIS Thermal Anomalies & Active Fires",
            "category": "Wildfires",
            "max_zoom": 6,
            "tile_matrix": "GoogleMapsCompatible_Level6",
            "ext": "png",
            "description": "Satellite infrared detections of active wildfires and thermal hotspots.",
        },
        {
            "id": "IMERG_Precipitation_Rate",
            "name": "GPM IMERG Precipitation Rate",
            "category": "Flood & Rainfall",
            "max_zoom": 6,
            "tile_matrix": "GoogleMapsCompatible_Level6",
            "ext": "png",
            "description": "Global Precipitation Measurement (GPM) multi-satellite rainfall rate.",
        },
        {
            "id": "MODIS_Terra_Aerosol",
            "name": "MODIS Aerosol Optical Depth (Smoke & Dust)",
            "category": "Air Quality & Haze",
            "max_zoom": 6,
            "tile_matrix": "GoogleMapsCompatible_Level6",
            "ext": "png",
            "description": "Atmospheric aerosol loading from wildfire smoke plumes and dust storms.",
        },
        {
            "id": "MODIS_Terra_NDVI_8Day",
            "name": "MODIS 8-Day Vegetation Index (NDVI)",
            "category": "Drought & Vegetation",
            "max_zoom": 9,
            "tile_matrix": "GoogleMapsCompatible_Level9",
            "ext": "png",
            "description": "Normalized Difference Vegetation Index for drought and crop stress monitoring.",
        },
        {
            "id": "GHRSST_L4_MUR_Sea_Surface_Temperature",
            "name": "MUR Global Sea Surface Temperature (SST)",
            "category": "Ocean & Marine",
            "max_zoom": 7,
            "tile_matrix": "GoogleMapsCompatible_Level7",
            "ext": "png",
            "description": "Multi-scale Ultra-high Resolution L4 Sea Surface Temperature analysis.",
        },
    ]
    for l in layers:
        l["tile_url_template"] = (
            f"https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{l['id']}/default/{{date}}/{l['tile_matrix']}/{{z}}/{{y}}/{{x}}.{l['ext']}"
        )
    return {
        "default_date": default_date,
        "layers": layers,
        "provider": "NASA Earthdata GIBS (Global Imagery Browse Services)",
        "data_type": "Satellite Remote Sensing Observation",
    }
