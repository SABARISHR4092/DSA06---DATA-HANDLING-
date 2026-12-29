from fastapi import APIRouter, Query, HTTPException
from typing import Optional
from backend.app.services import analytics_v2_service

router = APIRouter(tags=["Time Machine, Risk & Multi-Hazard Correlation"])


@router.get("/api/history/events")
async def get_historical_events(
    start_date: str = Query(..., description="YYYY-MM-DD"),
    end_date: str = Query(..., description="YYYY-MM-DD"),
    hazard_types: Optional[str] = Query(None),
    min_magnitude: float = Query(4.5, ge=0.0, le=10.0),
    include_usgs_archive: bool = Query(True),
):
    try:
        return await analytics_v2_service.get_historical_events(
            start_date=start_date,
            end_date=end_date,
            hazard_types=hazard_types,
            min_magnitude=min_magnitude,
            include_usgs_archive=include_usgs_archive,
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/api/history/compare-periods")
async def compare_weather_periods(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    start_a: str = Query(..., description="YYYY-MM-DD"),
    end_a: str = Query(..., description="YYYY-MM-DD"),
    start_b: str = Query(..., description="YYYY-MM-DD"),
    end_b: str = Query(..., description="YYYY-MM-DD"),
):
    try:
        return await analytics_v2_service.compare_weather_periods(
            latitude, longitude, start_a, end_a, start_b, end_b
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/api/analytics/risk-methodology")
def get_risk_methodology():
    return analytics_v2_service.compute_risk_and_exposure()


@router.get("/api/analytics/correlation")
def get_multi_hazard_correlation():
    return analytics_v2_service.compute_multi_hazard_correlation()
