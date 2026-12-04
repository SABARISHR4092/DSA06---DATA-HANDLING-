import logging
import asyncio
from datetime import datetime, timezone
from typing import Dict, Any, List
from backend.app.database import get_db_connection
from backend.app.ingestion.client import fetch_with_retry
from backend.app.services.cache import get_cached, set_cached

logger = logging.getLogger("earthwatch.monitoring")

OPEN_METEO_AQ = "https://air-quality-api.open-meteo.com/v1/air-quality"
OPEN_METEO_MARINE = "https://marine-api.open-meteo.com/v1/marine"

SWPC_KP_URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"
SWPC_SCALES_URL = "https://services.swpc.noaa.gov/products/noaa-scales.json"
SWPC_PLASMA_URL = "https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json"
SWPC_MAG_URL = "https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json"

OCEAN_MONITOR_POINTS = [
    {"name": "Bay of Bengal (Chennai Offshore)", "lat": 12.8, "lon": 81.5},
    {"name": "Arabian Sea (Mumbai Offshore)", "lat": 18.8, "lon": 71.8},
    {"name": "North Atlantic (Mid-Basin)", "lat": 35.0, "lon": -45.0},
    {"name": "North Pacific (Hawaii Offshore)", "lat": 21.5, "lon": -157.5},
    {"name": "South China Sea (Manila West)", "lat": 14.5, "lon": 118.5},
    {"name": "Tasman Sea (Sydney Offshore)", "lat": -33.9, "lon": 152.0},
    {"name": "English Channel (UK/France)", "lat": 50.2, "lon": -1.5},
    {"name": "Gulf of Mexico (Miami West)", "lat": 25.5, "lon": -84.0},
]


async def get_air_quality_detail(lat: float, lon: float) -> Dict[str, Any]:
    r_lat, r_lon = round(lat, 2), round(lon, 2)
    cache_key = f"mon_aq:{r_lat}:{r_lon}"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True}

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,dust,uv_index",
        "hourly": "pm2_5,pm10,us_aqi,ozone,nitrogen_dioxide,dust",
        "forecast_days": 3,
        "timezone": "auto",
    }
    res = await fetch_with_retry(OPEN_METEO_AQ, params=params, timeout_seconds=12.0)
    if not res or res.status_code != 200:
        raise RuntimeError("Open-Meteo Air Quality API unavailable.")

    d = res.json()
    curr = d.get("current") or {}
    h = d.get("hourly") or {}
    times = h.get("time") or []
    hourly = []
    for i, t in enumerate(times[:72]):
        hourly.append({
            "time": t,
            "us_aqi": (h.get("us_aqi") or [None])[i],
            "pm2_5": (h.get("pm2_5") or [None])[i],
            "pm10": (h.get("pm10") or [None])[i],
            "ozone": (h.get("ozone") or [None])[i],
            "no2": (h.get("nitrogen_dioxide") or [None])[i],
            "dust": (h.get("dust") or [None])[i],
        })

    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM hazards WHERE hazard_type = 'air_quality' ORDER BY magnitude_or_value DESC LIMIT 20;")
        global_alerts = [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()

    payload = {
        "latitude": lat,
        "longitude": lon,
        "timezone": d.get("timezone", "UTC"),
        "current": curr,
        "hourly": hourly,
        "global_aq_alerts": global_alerts,
        "provider": "Open-Meteo Air Quality API (CAMS Copernicus Atmospheric Monitoring)",
        "data_type": "Atmospheric Model Analysis & Forecast",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    set_cached(cache_key, "OPEN_METEO_AQ", payload, ttl_seconds=1800, data_type=payload["data_type"])
    return {**payload, "cached": False}


async def get_ocean_marine_detail(lat: float, lon: float) -> Dict[str, Any]:
    r_lat, r_lon = round(lat, 2), round(lon, 2)
    cache_key = f"mon_marine:{r_lat}:{r_lon}"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True}

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_period",
        "hourly": "wave_height,swell_wave_height,wave_period",
        "forecast_days": 5,
        "timezone": "UTC",
    }
    res = await fetch_with_retry(OPEN_METEO_MARINE, params=params, timeout_seconds=12.0)
    local_marine = res.json() if (res and res.status_code == 200) else {}

    # Batch probe global ocean stations
    lats = ",".join(str(p["lat"]) for p in OCEAN_MONITOR_POINTS)
    lons = ",".join(str(p["lon"]) for p in OCEAN_MONITOR_POINTS)
    b_res = await fetch_with_retry(
        OPEN_METEO_MARINE,
        params={"latitude": lats, "longitude": lons, "current": "wave_height,wave_direction,wave_period,swell_wave_height"},
        timeout_seconds=15.0,
    )
    stations = []
    if b_res and b_res.status_code == 200:
        b_json = b_res.json()
        if not isinstance(b_json, list):
            b_json = [b_json]
        for pt, item in zip(OCEAN_MONITOR_POINTS, b_json):
            c = item.get("current") or {}
            stations.append({**pt, **c})

    h = local_marine.get("hourly") or {}
    times = h.get("time") or []
    hourly = [
        {
            "time": t,
            "wave_height_m": (h.get("wave_height") or [None])[i],
            "swell_height_m": (h.get("swell_wave_height") or [None])[i],
            "wave_period_s": (h.get("wave_period") or [None])[i],
        }
        for i, t in enumerate(times[:96])
    ]

    payload = {
        "latitude": lat,
        "longitude": lon,
        "current": local_marine.get("current") or {},
        "hourly": hourly,
        "global_ocean_stations": stations,
        "provider": "Open-Meteo Marine Weather API (ECMWF WAM / MFWAM)",
        "data_type": "Ocean Wave Model Analysis & Forecast",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    set_cached(cache_key, "OPEN_METEO_MARINE", payload, ttl_seconds=1800, data_type=payload["data_type"])
    return {**payload, "cached": False}


async def get_space_weather_detail() -> Dict[str, Any]:
    cache_key = "mon_space_weather"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True}

    kp_res, scales_res, plasma_res, mag_res = await asyncio.gather(
        fetch_with_retry(SWPC_KP_URL, timeout_seconds=10.0, retries=1),
        fetch_with_retry(SWPC_SCALES_URL, timeout_seconds=10.0, retries=1),
        fetch_with_retry(SWPC_PLASMA_URL, timeout_seconds=10.0, retries=1),
        fetch_with_retry(SWPC_MAG_URL, timeout_seconds=10.0, retries=1),
        return_exceptions=True,
    )

    kp_series = []
    if hasattr(kp_res, "status_code") and kp_res.status_code == 200:
        rows = kp_res.json()
        for r in rows:
            try:
                if isinstance(r, dict) and r.get("Kp") is not None:
                    kp_series.append({"time_tag": r.get("time_tag"), "kp": float(r["Kp"]), "a_running": r.get("a_running")})
                elif isinstance(r, list) and len(r) >= 2 and r[0] != "time_tag":
                    kp_series.append({"time_tag": r[0], "kp": float(r[1]), "a_running": float(r[2]) if len(r) > 2 else None})
            except Exception:
                continue

    scales = {}
    if hasattr(scales_res, "status_code") and scales_res.status_code == 200:
        scales = scales_res.json()

    solar_wind = []
    if hasattr(plasma_res, "status_code") and plasma_res.status_code == 200:
        rows = plasma_res.json()
        for r in rows:
            try:
                if isinstance(r, dict) and r.get("proton_speed") is not None:
                    solar_wind.append({
                        "time_tag": r.get("time_tag"),
                        "density_p_cm3": round(float(r.get("proton_density") or 0.0), 2),
                        "speed_km_s": round(float(r["proton_speed"]), 1),
                        "temp_k": r.get("proton_temperature"),
                    })
            except Exception:
                continue

    imf_bz = []
    if hasattr(mag_res, "status_code") and mag_res.status_code == 200:
        rows = mag_res.json()
        for r in rows:
            try:
                if isinstance(r, dict) and (r.get("bz_gsm") is not None or r.get("bt") is not None):
                    imf_bz.append({
                        "time_tag": r.get("time_tag"),
                        "bz_gsm_nt": round(float(r.get("bz_gsm") or 0.0), 2),
                        "bt_nt": round(float(r.get("bt") or 0.0), 2),
                    })
            except Exception:
                continue

    payload = {
        "kp_index_series": kp_series[-32:],
        "latest_kp": kp_series[-1] if kp_series else None,
        "noaa_scales": scales,
        "solar_wind": solar_wind[-40:],
        "latest_solar_wind": solar_wind[-1] if solar_wind else None,
        "imf_bz": imf_bz[-40:],
        "latest_imf": imf_bz[-1] if imf_bz else None,
        "provider": "NOAA Space Weather Prediction Center (SWPC)",
        "data_type": "Official Satellite & Ground Magnetometer Observations",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    set_cached(cache_key, "NOAA_SWPC", payload, ttl_seconds=600, data_type=payload["data_type"])
    return {**payload, "cached": False}
