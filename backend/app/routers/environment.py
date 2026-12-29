from fastapi import APIRouter, Query, HTTPException
from typing import Optional
from backend.app.services import environment_service

router = APIRouter(tags=["Climate, Cyclones, Satellite, Flood & Drought"])


@router.get("/api/climate/trends")
async def get_climate_trends(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    start_year: int = Query(1985, ge=1950, le=2025),
    end_year: Optional[int] = Query(None, ge=1951, le=2026),
):
    try:
        return await environment_service.get_climate_trends(latitude, longitude, start_year=start_year, end_year=end_year)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/api/climate/global-summary")
async def get_global_climate_summary():
    try:
        return await environment_service.get_global_climate_benchmarks()
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/api/environment/flood")
async def get_flood_monitor(
    latitude: float = Query(23.81, ge=-90.0, le=90.0),
    longitude: float = Query(90.41, ge=-180.0, le=180.0),
):
    try:
        return await environment_service.get_flood_and_river_detail(latitude, longitude)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/api/environment/drought")
async def get_drought_monitor(
    latitude: float = Query(13.08, ge=-90.0, le=90.0),
    longitude: float = Query(80.27, ge=-180.0, le=180.0),
):
    try:
        return await environment_service.get_drought_and_vegetation(latitude, longitude)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/api/environment/cyclones")
async def get_cyclones():
    try:
        return await environment_service.get_cyclones_and_storms()
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/api/environment/satellite-layers")
def get_satellite_layers():
    return environment_service.get_satellite_layers_catalog()
