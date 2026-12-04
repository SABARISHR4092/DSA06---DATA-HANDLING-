from fastapi import APIRouter, Query, HTTPException
from typing import Optional
from backend.app.services import geo_service

router = APIRouter(prefix="/api/geo", tags=["Geography & Boundaries"])


@router.get("/search")
async def search_locations(
    q: str = Query(..., min_length=2, description="City, district, state, or country name"),
    count: int = Query(12, ge=1, le=25),
):
    return await geo_service.search_locations(q, count=count)


@router.get("/boundaries/{country_code}")
async def get_admin_boundaries(
    country_code: str,
    level: str = Query("ADM1", description="ADM0, ADM1 (State/Province), or ADM2 (District/County)"),
):
    iso3 = await geo_service.resolve_iso3_from_name(country_code)
    if not iso3:
        return {
            "available": False,
            "iso3": country_code.upper(),
            "level": level.upper(),
            "source": "geoBoundaries gbOpen",
            "reason": f"Could not resolve ISO-3166-1 alpha-3 code for '{country_code}'.",
            "geojson": None,
        }
    return await geo_service.fetch_admin_boundaries(iso3, level=level)


@router.get("/location-context")
async def get_location_context(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lon: float = Query(..., ge=-180.0, le=180.0),
):
    return await geo_service.reverse_location_context(lat, lon)


@router.get("/regions-summary")
def get_regions_summary():
    return geo_service.get_country_hazard_summary()
