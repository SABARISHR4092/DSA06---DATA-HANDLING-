import logging
import asyncio
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional

from backend.app.ingestion.client import fetch_with_retry
from backend.app.services.cache import get_cached, set_cached
from backend.app.services.geo_service import search_locations

logger = logging.getLogger("earthwatch.weather")

OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"

WMO_WEATHER_CODES: Dict[int, Dict[str, str]] = {
    0: {"label": "Clear Sky", "category": "clear"},
    1: {"label": "Mainly Clear", "category": "clear"},
    2: {"label": "Partly Cloudy", "category": "cloudy"},
    3: {"label": "Overcast", "category": "cloudy"},
    45: {"label": "Fog", "category": "fog"},
    48: {"label": "Depositing Rime Fog", "category": "fog"},
    51: {"label": "Light Drizzle", "category": "rain"},
    53: {"label": "Moderate Drizzle", "category": "rain"},
    55: {"label": "Dense Drizzle", "category": "rain"},
    56: {"label": "Freezing Drizzle", "category": "snow"},
    57: {"label": "Dense Freezing Drizzle", "category": "snow"},
    61: {"label": "Slight Rain", "category": "rain"},
    63: {"label": "Moderate Rain", "category": "rain"},
    65: {"label": "Heavy Rain", "category": "rain"},
    66: {"label": "Freezing Rain", "category": "snow"},
    67: {"label": "Heavy Freezing Rain", "category": "snow"},
    71: {"label": "Slight Snow Fall", "category": "snow"},
    73: {"label": "Moderate Snow Fall", "category": "snow"},
    75: {"label": "Heavy Snow Fall", "category": "snow"},
    77: {"label": "Snow Grains", "category": "snow"},
    80: {"label": "Slight Rain Showers", "category": "rain"},
    81: {"label": "Moderate Rain Showers", "category": "rain"},
    82: {"label": "Violent Rain Showers", "category": "storm"},
    85: {"label": "Slight Snow Showers", "category": "snow"},
    86: {"label": "Heavy Snow Showers", "category": "snow"},
    95: {"label": "Thunderstorm", "category": "storm"},
    96: {"label": "Thunderstorm with Slight Hail", "category": "storm"},
    99: {"label": "Thunderstorm with Heavy Hail", "category": "storm"},
}

# 52 globally distributed synoptic reference locations for Global Weather Map
GLOBAL_SYNOPTIC_POINTS = [
    {"name": "Chennai", "country": "India", "lat": 13.08, "lon": 80.27},
    {"name": "Mumbai", "country": "India", "lat": 19.08, "lon": 72.88},
    {"name": "New Delhi", "country": "India", "lat": 28.61, "lon": 77.21},
    {"name": "Bengaluru", "country": "India", "lat": 12.97, "lon": 77.59},
    {"name": "Kolkata", "country": "India", "lat": 22.57, "lon": 88.36},
    {"name": "Colombo", "country": "Sri Lanka", "lat": 6.93, "lon": 79.85},
    {"name": "Dhaka", "country": "Bangladesh", "lat": 23.81, "lon": 90.41},
    {"name": "Karachi", "country": "Pakistan", "lat": 24.86, "lon": 67.01},
    {"name": "Dubai", "country": "UAE", "lat": 25.20, "lon": 55.27},
    {"name": "Riyadh", "country": "Saudi Arabia", "lat": 24.71, "lon": 46.68},
    {"name": "Tehran", "country": "Iran", "lat": 35.69, "lon": 51.39},
    {"name": "Istanbul", "country": "Turkey", "lat": 41.01, "lon": 28.98},
    {"name": "Bangkok", "country": "Thailand", "lat": 13.76, "lon": 100.50},
    {"name": "Singapore", "country": "Singapore", "lat": 1.35, "lon": 103.82},
    {"name": "Jakarta", "country": "Indonesia", "lat": -6.21, "lon": 106.85},
    {"name": "Manila", "country": "Philippines", "lat": 14.60, "lon": 120.98},
    {"name": "Hanoi", "country": "Vietnam", "lat": 21.03, "lon": 105.85},
    {"name": "Beijing", "country": "China", "lat": 39.90, "lon": 116.41},
    {"name": "Shanghai", "country": "China", "lat": 31.23, "lon": 121.47},
    {"name": "Tokyo", "country": "Japan", "lat": 35.68, "lon": 139.65},
    {"name": "Seoul", "country": "South Korea", "lat": 37.57, "lon": 126.98},
    {"name": "Almaty", "country": "Kazakhstan", "lat": 43.22, "lon": 76.85},
    {"name": "Novosibirsk", "country": "Russia", "lat": 55.01, "lon": 82.93},
    {"name": "Yakutsk", "country": "Russia", "lat": 62.03, "lon": 129.73},
    {"name": "Moscow", "country": "Russia", "lat": 55.76, "lon": 37.62},
    {"name": "London", "country": "UK", "lat": 51.51, "lon": -0.13},
    {"name": "Paris", "country": "France", "lat": 48.86, "lon": 2.35},
    {"name": "Madrid", "country": "Spain", "lat": 40.42, "lon": -3.70},
    {"name": "Berlin", "country": "Germany", "lat": 52.52, "lon": 13.40},
    {"name": "Rome", "country": "Italy", "lat": 41.90, "lon": 12.50},
    {"name": "Athens", "country": "Greece", "lat": 37.98, "lon": 23.73},
    {"name": "Reykjavik", "country": "Iceland", "lat": 64.15, "lon": -21.94},
    {"name": "Cairo", "country": "Egypt", "lat": 30.04, "lon": 31.24},
    {"name": "Casablanca", "country": "Morocco", "lat": 33.57, "lon": -7.59},
    {"name": "Lagos", "country": "Nigeria", "lat": 6.52, "lon": 3.38},
    {"name": "Nairobi", "country": "Kenya", "lat": -1.29, "lon": 36.82},
    {"name": "Addis Ababa", "country": "Ethiopia", "lat": 9.03, "lon": 38.74},
    {"name": "Kinshasa", "country": "DR Congo", "lat": -4.44, "lon": 15.27},
    {"name": "Cape Town", "country": "South Africa", "lat": -33.92, "lon": 18.42},
    {"name": "New York", "country": "USA", "lat": 40.71, "lon": -74.01},
    {"name": "Miami", "country": "USA", "lat": 25.76, "lon": -80.19},
    {"name": "Chicago", "country": "USA", "lat": 41.88, "lon": -87.63},
    {"name": "Los Angeles", "country": "USA", "lat": 34.05, "lon": -118.24},
    {"name": "Anchorage", "country": "USA", "lat": 61.22, "lon": -149.90},
    {"name": "Toronto", "country": "Canada", "lat": 43.65, "lon": -79.38},
    {"name": "Mexico City", "country": "Mexico", "lat": 19.43, "lon": -99.13},
    {"name": "Bogota", "country": "Colombia", "lat": 4.71, "lon": -74.07},
    {"name": "Manaus", "country": "Brazil", "lat": -3.12, "lon": -60.02},
    {"name": "Sao Paulo", "country": "Brazil", "lat": -23.55, "lon": -46.63},
    {"name": "Santiago", "country": "Chile", "lat": -33.45, "lon": -70.67},
    {"name": "Buenos Aires", "country": "Argentina", "lat": -34.60, "lon": -58.38},
    {"name": "Sydney", "country": "Australia", "lat": -33.87, "lon": 151.21},
    {"name": "Darwin", "country": "Australia", "lat": -12.46, "lon": 130.84},
    {"name": "Auckland", "country": "New Zealand", "lat": -36.85, "lon": 174.76},
]


def decode_wmo(code: Optional[int]) -> Dict[str, str]:
    if code is None:
        return {"label": "Unknown", "category": "unknown"}
    return WMO_WEATHER_CODES.get(int(code), {"label": f"WMO Code {code}", "category": "unknown"})


async def get_current_weather(lat: float, lon: float, force_refresh: bool = False) -> Dict[str, Any]:
    r_lat, r_lon = round(lat, 3), round(lon, 3)
    cache_key = f"wx_current:{r_lat}:{r_lon}"

    if not force_refresh:
        cached = get_cached(cache_key, allow_stale=False)
        if cached:
            return {
                **cached["payload"],
                "cached": True,
                "is_stale": False,
                "age_seconds": cached["age_seconds"],
                "retrieved_at_utc": cached["fetched_at_utc"],
            }

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": ",".join([
            "temperature_2m", "relative_humidity_2m", "apparent_temperature", "is_day",
            "precipitation", "rain", "showers", "snowfall", "weather_code", "cloud_cover",
            "pressure_msl", "surface_pressure", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m"
        ]),
        "hourly": "uv_index,visibility,precipitation_probability",
        "daily": "sunrise,sunset,uv_index_max",
        "forecast_days": 1,
        "timezone": "auto",
    }

    res = await fetch_with_retry(OPEN_METEO_FORECAST, params=params, timeout_seconds=12.0)
    if not res or res.status_code != 200:
        stale = get_cached(cache_key, allow_stale=True)
        if stale:
            return {
                **stale["payload"],
                "cached": True,
                "is_stale": True,
                "age_seconds": stale["age_seconds"],
                "retrieved_at_utc": stale["fetched_at_utc"],
                "stale_warning": "Weather provider temporarily unreachable; displaying cached data.",
            }
        raise RuntimeError("Open-Meteo Forecast API unavailable and no cached data exists.")

    data = res.json()
    curr = data.get("current") or {}
    hourly = data.get("hourly") or {}
    daily = data.get("daily") or {}

    # Match current hour index for UV & visibility
    curr_time = curr.get("time", "")
    h_times = hourly.get("time") or []
    h_idx = 0
    if curr_time and h_times:
        prefix = curr_time[:13]
        for idx, t in enumerate(h_times):
            if t.startswith(prefix):
                h_idx = idx
                break

    uv_list = hourly.get("uv_index") or []
    vis_list = hourly.get("visibility") or []
    pprob_list = hourly.get("precipitation_probability") or []

    uv_val = uv_list[h_idx] if h_idx < len(uv_list) else None
    vis_m = vis_list[h_idx] if h_idx < len(vis_list) else None
    pprob = pprob_list[h_idx] if h_idx < len(pprob_list) else None

    wmo = decode_wmo(curr.get("weather_code"))
    now_utc = datetime.now(timezone.utc).isoformat()

    payload = {
        "latitude": data.get("latitude", lat),
        "longitude": data.get("longitude", lon),
        "elevation_m": data.get("elevation"),
        "timezone": data.get("timezone", "UTC"),
        "timezone_abbreviation": data.get("timezone_abbreviation", "UTC"),
        "utc_offset_seconds": data.get("utc_offset_seconds", 0),
        "observation_time_local": curr.get("time"),
        "retrieved_at_utc": now_utc,
        "provider": "Open-Meteo Forecast API (NWP Seamless Global Model)",
        "data_type": "Model-Derived Current Condition",
        "is_station_observation": False,
        "provenance_note": "Values represent numerical weather prediction model nowcasts at grid cell coordinates, not direct physical airport station observations.",
        "current": {
            "temperature_c": curr.get("temperature_2m"),
            "feels_like_c": curr.get("apparent_temperature"),
            "humidity_pct": curr.get("relative_humidity_2m"),
            "rain_mm": curr.get("rain"),
            "precipitation_mm": curr.get("precipitation"),
            "precipitation_probability_pct": pprob,
            "wind_speed_kmh": curr.get("wind_speed_10m"),
            "wind_direction_deg": curr.get("wind_direction_10m"),
            "wind_gusts_kmh": curr.get("wind_gusts_10m"),
            "pressure_msl_hpa": curr.get("pressure_msl"),
            "surface_pressure_hpa": curr.get("surface_pressure"),
            "cloud_cover_pct": curr.get("cloud_cover"),
            "uv_index": uv_val,
            "visibility_km": round(vis_m / 1000.0, 2) if vis_m is not None else None,
            "is_day": curr.get("is_day") == 1,
            "weather_code": curr.get("weather_code"),
            "condition": wmo["label"],
            "condition_category": wmo["category"],
            "sunrise": (daily.get("sunrise") or [None])[0],
            "sunset": (daily.get("sunset") or [None])[0],
            "uv_index_max": (daily.get("uv_index_max") or [None])[0],
        },
        "units": {
            "temperature": "°C",
            "precipitation": "mm",
            "wind_speed": "km/h",
            "pressure": "hPa",
            "visibility": "km",
            "humidity": "%",
            "cloud_cover": "%",
        },
    }

    set_cached(cache_key, "OPEN_METEO_FORECAST", payload, ttl_seconds=600, data_type="Model-Derived Current Condition")
    return {**payload, "cached": False, "is_stale": False, "age_seconds": 0}


async def get_hourly_weather(lat: float, lon: float, hours: int = 72, force_refresh: bool = False) -> Dict[str, Any]:
    r_lat, r_lon = round(lat, 3), round(lon, 3)
    days_needed = max(1, min(7, (hours + 23) // 24))
    cache_key = f"wx_hourly:{r_lat}:{r_lon}:{days_needed}"

    if not force_refresh:
        cached = get_cached(cache_key, allow_stale=False)
        if cached:
            payload = cached["payload"]
            return {
                **payload,
                "hourly": payload["hourly"][:hours],
                "cached": True,
                "is_stale": False,
                "retrieved_at_utc": cached["fetched_at_utc"],
            }

    params = {
        "latitude": lat,
        "longitude": lon,
        "hourly": ",".join([
            "temperature_2m", "relative_humidity_2m", "apparent_temperature",
            "precipitation_probability", "precipitation", "rain", "weather_code",
            "pressure_msl", "cloud_cover", "visibility", "wind_speed_10m",
            "wind_direction_10m", "wind_gusts_10m", "uv_index"
        ]),
        "forecast_days": days_needed,
        "timezone": "auto",
    }

    res = await fetch_with_retry(OPEN_METEO_FORECAST, params=params, timeout_seconds=12.0)
    if not res or res.status_code != 200:
        stale = get_cached(cache_key, allow_stale=True)
        if stale:
            payload = stale["payload"]
            return {
                **payload,
                "hourly": payload["hourly"][:hours],
                "cached": True,
                "is_stale": True,
                "stale_warning": "Hourly forecast provider unreachable; showing cached forecast.",
            }
        raise RuntimeError("Hourly forecast API unavailable.")

    data = res.json()
    h = data.get("hourly") or {}
    times = h.get("time") or []
    rows = []
    for i, t in enumerate(times):
        code = (h.get("weather_code") or [None])[i] if i < len(h.get("weather_code") or []) else None
        vis = (h.get("visibility") or [None])[i] if i < len(h.get("visibility") or []) else None
        rows.append({
            "time": t,
            "temperature_c": (h.get("temperature_2m") or [None])[i],
            "feels_like_c": (h.get("apparent_temperature") or [None])[i],
            "humidity_pct": (h.get("relative_humidity_2m") or [None])[i],
            "precipitation_mm": (h.get("precipitation") or [None])[i],
            "rain_mm": (h.get("rain") or [None])[i],
            "precipitation_probability_pct": (h.get("precipitation_probability") or [None])[i],
            "wind_speed_kmh": (h.get("wind_speed_10m") or [None])[i],
            "wind_direction_deg": (h.get("wind_direction_10m") or [None])[i],
            "wind_gusts_kmh": (h.get("wind_gusts_10m") or [None])[i],
            "pressure_msl_hpa": (h.get("pressure_msl") or [None])[i],
            "cloud_cover_pct": (h.get("cloud_cover") or [None])[i],
            "uv_index": (h.get("uv_index") or [None])[i],
            "visibility_km": round(vis / 1000.0, 2) if vis is not None else None,
            "weather_code": code,
            "condition": decode_wmo(code)["label"],
        })

    payload = {
        "latitude": data.get("latitude", lat),
        "longitude": data.get("longitude", lon),
        "timezone": data.get("timezone", "UTC"),
        "provider": "Open-Meteo Forecast API",
        "data_type": "Forecast",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "hourly": rows,
    }
    set_cached(cache_key, "OPEN_METEO_FORECAST", payload, ttl_seconds=900, data_type="Forecast")
    return {**payload, "hourly": rows[:hours], "cached": False, "is_stale": False}


async def get_forecast_weather(lat: float, lon: float, days: int = 7, force_refresh: bool = False) -> Dict[str, Any]:
    r_lat, r_lon = round(lat, 3), round(lon, 3)
    days_clamped = max(1, min(14, days))
    cache_key = f"wx_daily:{r_lat}:{r_lon}:{days_clamped}"

    if not force_refresh:
        cached = get_cached(cache_key, allow_stale=False)
        if cached:
            return {**cached["payload"], "cached": True, "is_stale": False}

    params = {
        "latitude": lat,
        "longitude": lon,
        "daily": ",".join([
            "weather_code", "temperature_2m_max", "temperature_2m_min",
            "apparent_temperature_max", "apparent_temperature_min",
            "sunrise", "sunset", "uv_index_max", "precipitation_sum",
            "rain_sum", "precipitation_probability_max",
            "wind_speed_10m_max", "wind_gusts_10m_max", "wind_direction_10m_dominant"
        ]),
        "forecast_days": days_clamped,
        "timezone": "auto",
    }

    res = await fetch_with_retry(OPEN_METEO_FORECAST, params=params, timeout_seconds=12.0)
    if not res or res.status_code != 200:
        stale = get_cached(cache_key, allow_stale=True)
        if stale:
            return {**stale["payload"], "cached": True, "is_stale": True, "stale_warning": "Daily forecast provider unreachable; showing cached data."}
        raise RuntimeError("Daily forecast API unavailable.")

    data = res.json()
    d = data.get("daily") or {}
    dates = d.get("time") or []
    daily_rows = []
    for i, dt_str in enumerate(dates):
        code = (d.get("weather_code") or [None])[i]
        daily_rows.append({
            "date": dt_str,
            "temp_max_c": (d.get("temperature_2m_max") or [None])[i],
            "temp_min_c": (d.get("temperature_2m_min") or [None])[i],
            "feels_max_c": (d.get("apparent_temperature_max") or [None])[i],
            "feels_min_c": (d.get("apparent_temperature_min") or [None])[i],
            "precipitation_sum_mm": (d.get("precipitation_sum") or [None])[i],
            "rain_sum_mm": (d.get("rain_sum") or [None])[i],
            "precip_probability_max_pct": (d.get("precipitation_probability_max") or [None])[i],
            "wind_speed_max_kmh": (d.get("wind_speed_10m_max") or [None])[i],
            "wind_gusts_max_kmh": (d.get("wind_gusts_10m_max") or [None])[i],
            "wind_direction_dominant_deg": (d.get("wind_direction_10m_dominant") or [None])[i],
            "uv_index_max": (d.get("uv_index_max") or [None])[i],
            "sunrise": (d.get("sunrise") or [None])[i],
            "sunset": (d.get("sunset") or [None])[i],
            "weather_code": code,
            "condition": decode_wmo(code)["label"],
        })

    payload = {
        "latitude": data.get("latitude", lat),
        "longitude": data.get("longitude", lon),
        "timezone": data.get("timezone", "UTC"),
        "days": days_clamped,
        "provider": "Open-Meteo Forecast API",
        "data_type": "Forecast",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "daily": daily_rows,
    }
    set_cached(cache_key, "OPEN_METEO_FORECAST", payload, ttl_seconds=1800, data_type="Forecast")
    return {**payload, "cached": False, "is_stale": False}


async def get_weather_history(
    lat: float,
    lon: float,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).date()
    if not end_date:
        end_date = (now - timedelta(days=5)).isoformat()
    if not start_date:
        start_date = (now - timedelta(days=35)).isoformat()

    r_lat, r_lon = round(lat, 3), round(lon, 3)
    cache_key = f"wx_hist:{r_lat}:{r_lon}:{start_date}:{end_date}"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True, "is_stale": False}

    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": start_date,
        "end_date": end_date,
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,rain_sum,wind_speed_10m_max",
        "timezone": "auto",
    }

    res = await fetch_with_retry(OPEN_METEO_ARCHIVE, params=params, timeout_seconds=18.0)
    if not res or res.status_code != 200:
        stale = get_cached(cache_key, allow_stale=True)
        if stale:
            return {**stale["payload"], "cached": True, "is_stale": True}
        raise RuntimeError("Open-Meteo Historical Reanalysis API unavailable.")

    data = res.json()
    d = data.get("daily") or {}
    dates = d.get("time") or []
    rows = []
    for i, dt_str in enumerate(dates):
        code = (d.get("weather_code") or [None])[i]
        rows.append({
            "date": dt_str,
            "temp_max_c": (d.get("temperature_2m_max") or [None])[i],
            "temp_min_c": (d.get("temperature_2m_min") or [None])[i],
            "temp_mean_c": (d.get("temperature_2m_mean") or [None])[i],
            "precipitation_sum_mm": (d.get("precipitation_sum") or [None])[i],
            "rain_sum_mm": (d.get("rain_sum") or [None])[i],
            "wind_speed_max_kmh": (d.get("wind_speed_10m_max") or [None])[i],
            "weather_code": code,
            "condition": decode_wmo(code)["label"],
        })

    payload = {
        "latitude": data.get("latitude", lat),
        "longitude": data.get("longitude", lon),
        "timezone": data.get("timezone", "UTC"),
        "start_date": start_date,
        "end_date": end_date,
        "provider": "Open-Meteo Historical Weather API (ERA5 Reanalysis)",
        "data_type": "Historical Reanalysis",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "daily": rows,
    }
    set_cached(cache_key, "OPEN_METEO_ARCHIVE", payload, ttl_seconds=86400, data_type="Historical Reanalysis")
    return {**payload, "cached": False, "is_stale": False}


async def get_global_weather_grid(hour_offset: int = 0) -> Dict[str, Any]:
    """
    Retrieves genuine Open-Meteo gridded forecast points for 54 global synoptic locations
    at a specified forecast offset (0, 6, 12, 24, 48, 72, or 168 hours).
    Never interpolates fake continuous surfaces.
    """
    allowed_offsets = [0, 6, 12, 24, 48, 72, 168]
    offset = min(allowed_offsets, key=lambda x: abs(x - hour_offset))
    cache_key = f"wx_global_grid:{offset}"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {**cached["payload"], "cached": True, "is_stale": False}

    lats = ",".join(str(p["lat"]) for p in GLOBAL_SYNOPTIC_POINTS)
    lons = ",".join(str(p["lon"]) for p in GLOBAL_SYNOPTIC_POINTS)
    forecast_days = 8 if offset >= 168 else 4

    params = {
        "latitude": lats,
        "longitude": lons,
        "hourly": "temperature_2m,precipitation,precipitation_probability,relative_humidity_2m,pressure_msl,cloud_cover,wind_speed_10m,wind_direction_10m,uv_index,weather_code",
        "forecast_days": forecast_days,
        "timezone": "UTC",
    }

    res = await fetch_with_retry(OPEN_METEO_FORECAST, params=params, timeout_seconds=20.0)
    if not res or res.status_code != 200:
        stale = get_cached(cache_key, allow_stale=True)
        if stale:
            return {**stale["payload"], "cached": True, "is_stale": True}
        raise RuntimeError("Global synoptic grid forecast unavailable.")

    raw_list = res.json()
    if not isinstance(raw_list, list):
        raw_list = [raw_list]

    now_utc = datetime.now(timezone.utc)
    target_hour = (now_utc + timedelta(hours=offset)).strftime("%Y-%m-%dT%H:00")
    points = []

    for pt, item in zip(GLOBAL_SYNOPTIC_POINTS, raw_list):
        h = item.get("hourly") or {}
        times = h.get("time") or []
        idx = min(offset, len(times) - 1) if times else 0
        for i, t in enumerate(times):
            if t >= target_hour:
                idx = i
                break
        if not times:
            continue

        code = (h.get("weather_code") or [None])[idx]
        points.append({
            "name": pt["name"],
            "country": pt["country"],
            "lat": pt["lat"],
            "lon": pt["lon"],
            "valid_time_utc": times[idx] + ":00Z" if len(times[idx]) == 16 else times[idx],
            "temperature_c": (h.get("temperature_2m") or [None])[idx],
            "precipitation_mm": (h.get("precipitation") or [None])[idx],
            "precipitation_probability_pct": (h.get("precipitation_probability") or [None])[idx],
            "humidity_pct": (h.get("relative_humidity_2m") or [None])[idx],
            "pressure_msl_hpa": (h.get("pressure_msl") or [None])[idx],
            "cloud_cover_pct": (h.get("cloud_cover") or [None])[idx],
            "wind_speed_kmh": (h.get("wind_speed_10m") or [None])[idx],
            "wind_direction_deg": (h.get("wind_direction_10m") or [None])[idx],
            "uv_index": (h.get("uv_index") or [None])[idx],
            "weather_code": code,
            "condition": decode_wmo(code)["label"],
        })

    payload = {
        "hour_offset": offset,
        "valid_time_utc": points[0]["valid_time_utc"] if points else target_hour,
        "retrieved_at_utc": now_utc.isoformat(),
        "data_type": "Model-Derived Current Condition" if offset == 0 else f"Forecast (+{offset}h)",
        "provider": "Open-Meteo Multi-Point Synoptic Grid",
        "point_count": len(points),
        "points": points,
    }
    set_cached(cache_key, "OPEN_METEO_FORECAST", payload, ttl_seconds=900, data_type=payload["data_type"])
    return {**payload, "cached": False, "is_stale": False}
