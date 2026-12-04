from fastapi import APIRouter, Query, HTTPException
from backend.app.services import monitoring_service

router = APIRouter(prefix="/api/monitoring", tags=["Air Quality, Ocean & Space Weather"])


@router.get("/air-quality")
async def get_air_quality(
    latitude: float = Query(13.08, ge=-90.0, le=90.0),
    longitude: float = Query(80.27, ge=-180.0, le=180.0),
):
    try:
        return await monitoring_service.get_air_quality_detail(latitude, longitude)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/marine")
async def get_ocean_marine(
    latitude: float = Query(12.8, ge=-90.0, le=90.0),
    longitude: float = Query(81.5, ge=-180.0, le=180.0),
):
    try:
        return await monitoring_service.get_ocean_marine_detail(latitude, longitude)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/space-weather")
async def get_space_weather():
    try:
        return await monitoring_service.get_space_weather_detail()
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))
