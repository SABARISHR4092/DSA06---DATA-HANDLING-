from fastapi import APIRouter, Query, HTTPException
from typing import Optional
import asyncio
from backend.app.services import weather_service, geo_service

router = APIRouter(prefix="/api/weather", tags=["Live Weather & Forecast"])


@router.get("/geocode")
async def geocode_location(
    name: str = Query(..., min_length=2, description="City, district, state, or country name"),
    count: int = Query(12, ge=1, le=25),
):
    return await geo_service.search_locations(name, count=count)


@router.get("/current")
async def get_current_weather(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    force_refresh: bool = Query(False),
):
    try:
        return await weather_service.get_current_weather(latitude, longitude, force_refresh=force_refresh)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/hourly")
async def get_hourly_weather(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    hours: int = Query(72, ge=6, le=168),
    force_refresh: bool = Query(False),
):
    try:
        return await weather_service.get_hourly_weather(latitude, longitude, hours=hours, force_refresh=force_refresh)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/forecast")
async def get_forecast_weather(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    days: int = Query(7, ge=1, le=14),
    force_refresh: bool = Query(False),
):
    try:
        return await weather_service.get_forecast_weather(latitude, longitude, days=days, force_refresh=force_refresh)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/history")
async def get_weather_history(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
):
    try:
        return await weather_service.get_weather_history(latitude, longitude, start_date=start_date, end_date=end_date)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/bundle")
async def get_city_weather_bundle(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    force_refresh: bool = Query(False),
):
    """Fetches current, 72h hourly, and 7-day daily forecast together in parallel."""
    try:
        current, hourly, forecast = await asyncio.gather(
            weather_service.get_current_weather(latitude, longitude, force_refresh=force_refresh),
            weather_service.get_hourly_weather(latitude, longitude, hours=72, force_refresh=force_refresh),
            weather_service.get_forecast_weather(latitude, longitude, days=7, force_refresh=force_refresh),
        )
        return {
            "latitude": current["latitude"],
            "longitude": current["longitude"],
            "timezone": current["timezone"],
            "current": current,
            "hourly": hourly,
            "forecast": forecast,
        }
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/global-grid")
async def get_global_weather_grid(
    hour_offset: int = Query(0, ge=0, le=168),
):
    try:
        return await weather_service.get_global_weather_grid(hour_offset=hour_offset)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/compare")
async def compare_cities_weather(
    coords: str = Query(..., description="Semicolon-separated name|lat|lon entries, e.g. Chennai|13.08|80.27;Mumbai|19.08|72.88"),
):
    """Fetches current, hourly (48h), and 7-day forecast in parallel for up to 6 cities."""
    entries = []
    for raw in coords.split(";")[:6]:
        parts = raw.split("|")
        if len(parts) == 3:
            try:
                entries.append((parts[0].strip(), float(parts[1]), float(parts[2])))
            except ValueError:
                continue
    if not entries:
        raise HTTPException(status_code=400, detail="Provide at least one valid 'name|lat|lon' coordinate.")

    async def load_one(name: str, lat: float, lon: float):
        curr, hourly, daily = await asyncio.gather(
            weather_service.get_current_weather(lat, lon),
            weather_service.get_hourly_weather(lat, lon, hours=48),
            weather_service.get_forecast_weather(lat, lon, days=7),
        )
        return {"name": name, "latitude": lat, "longitude": lon, "current": curr, "hourly": hourly, "forecast": daily}

    results = await asyncio.gather(*(load_one(n, la, lo) for n, la, lo in entries), return_exceptions=True)
    cities = [r for r in results if isinstance(r, dict)]
    return {"cities": cities, "provider": "Open-Meteo Forecast API", "count": len(cities)}

