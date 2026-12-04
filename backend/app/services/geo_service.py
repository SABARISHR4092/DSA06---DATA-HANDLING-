import json
import math
import logging
import asyncio
import time
from pathlib import Path
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Tuple

from backend.app.config import settings
from backend.app.database import get_db_connection
from backend.app.ingestion.client import fetch_with_retry
from backend.app.services.cache import get_cached, set_cached

logger = logging.getLogger("earthwatch.geo")

GEO_CACHE_DIR = Path(settings.DATABASE_PATH).resolve().parent / "geo_cache"
GEO_CACHE_DIR.mkdir(parents=True, exist_ok=True)

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
GEOBOUNDARIES_API = "https://www.geoboundaries.org/api/current/gbOpen"
NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse"

_last_nominatim_ts = 0.0

# ISO-3166-1 numeric -> (iso3, iso2, continent, name) for Natural Earth / world-atlas matching
CONTINENT_BY_ISO2: Dict[str, str] = {
    # Asia
    "IN": "Asia", "CN": "Asia", "JP": "Asia", "KR": "Asia", "KP": "Asia", "TW": "Asia",
    "PK": "Asia", "BD": "Asia", "LK": "Asia", "NP": "Asia", "BT": "Asia", "AF": "Asia",
    "IR": "Asia", "IQ": "Asia", "SA": "Asia", "AE": "Asia", "OM": "Asia", "YE": "Asia",
    "QA": "Asia", "KW": "Asia", "BH": "Asia", "JO": "Asia", "SY": "Asia", "LB": "Asia",
    "IL": "Asia", "PS": "Asia", "TR": "Asia", "GE": "Asia", "AM": "Asia", "AZ": "Asia",
    "KZ": "Asia", "UZ": "Asia", "TM": "Asia", "KG": "Asia", "TJ": "Asia", "MN": "Asia",
    # Southeast Asia
    "ID": "Southeast Asia", "PH": "Southeast Asia", "VN": "Southeast Asia", "TH": "Southeast Asia",
    "MY": "Southeast Asia", "SG": "Southeast Asia", "MM": "Southeast Asia", "KH": "Southeast Asia",
    "LA": "Southeast Asia", "BN": "Southeast Asia", "TL": "Southeast Asia",
    # Europe
    "GB": "Europe", "FR": "Europe", "DE": "Europe", "IT": "Europe", "ES": "Europe", "PT": "Europe",
    "NL": "Europe", "BE": "Europe", "LU": "Europe", "CH": "Europe", "AT": "Europe", "PL": "Europe",
    "CZ": "Europe", "SK": "Europe", "HU": "Europe", "RO": "Europe", "BG": "Europe", "GR": "Europe",
    "SE": "Europe", "NO": "Europe", "FI": "Europe", "DK": "Europe", "IS": "Europe", "IE": "Europe",
    "UA": "Europe", "BY": "Europe", "RU": "Europe", "RS": "Europe", "HR": "Europe", "SI": "Europe",
    "BA": "Europe", "ME": "Europe", "AL": "Europe", "MK": "Europe", "EE": "Europe", "LV": "Europe",
    "LT": "Europe", "MD": "Europe",
    # North America
    "US": "North America", "CA": "North America", "MX": "North America", "GT": "North America",
    "HN": "North America", "SV": "North America", "NI": "North America", "CR": "North America",
    "PA": "North America", "CU": "North America", "JM": "North America", "HT": "North America",
    "DO": "North America", "BS": "North America", "BZ": "North America", "GL": "North America",
    # South America
    "BR": "South America", "AR": "South America", "CL": "South America", "CO": "South America",
    "PE": "South America", "VE": "South America", "EC": "South America", "BO": "South America",
    "PY": "South America", "UY": "South America", "GY": "South America", "SR": "South America",
    # Africa
    "NG": "Africa", "ZA": "Africa", "EG": "Africa", "KE": "Africa", "ET": "Africa", "TZ": "Africa",
    "UG": "Africa", "GH": "Africa", "CI": "Africa", "SN": "Africa", "CM": "Africa", "CD": "Africa",
    "CG": "Africa", "AO": "Africa", "MZ": "Africa", "MG": "Africa", "DZ": "Africa", "MA": "Africa",
    "TN": "Africa", "LY": "Africa", "SD": "Africa", "SS": "Africa", "SO": "Africa", "ZM": "Africa",
    "ZW": "Africa", "BW": "Africa", "NA": "Africa", "ML": "Africa", "NE": "Africa", "TD": "Africa",
    "BF": "Africa", "SL": "Africa", "LR": "Africa", "GN": "Africa", "RW": "Africa", "MW": "Africa",
    # Oceania
    "AU": "Oceania", "NZ": "Oceania", "PG": "Oceania", "FJ": "Oceania", "SB": "Oceania",
    "VU": "Oceania", "NC": "Oceania", "WS": "Oceania", "TO": "Oceania",
}

COUNTRY_NAME_TO_ISO3: Dict[str, str] = {
    "india": "IND", "united states": "USA", "united states of america": "USA", "usa": "USA",
    "china": "CHN", "japan": "JPN", "indonesia": "IDN", "philippines": "PHL",
    "brazil": "BRA", "australia": "AUS", "canada": "CAN", "russia": "RUS",
    "united kingdom": "GBR", "france": "FRA", "germany": "DEU", "spain": "ESP",
    "italy": "ITA", "mexico": "MEX", "chile": "CHL", "peru": "PER", "colombia": "COL",
    "argentina": "ARG", "south africa": "ZAF", "nigeria": "NGA", "egypt": "EGY",
    "kenya": "KEN", "pakistan": "PAK", "bangladesh": "BGD", "sri lanka": "LKA",
    "nepal": "NPL", "thailand": "THA", "vietnam": "VNM", "malaysia": "MYS",
    "south korea": "KOR", "turkey": "TUR", "iran": "IRN", "saudi arabia": "SAU",
    "new zealand": "NZL", "norway": "NOR", "sweden": "SWE", "greece": "GRC",
    "iceland": "ISL", "portugal": "PRT", "taiwan": "TWN", "myanmar": "MMR",
    "ethiopia": "ETH", "morocco": "MAR", "ukraine": "UKR", "poland": "POL",
}

ISO2_TO_ISO3: Dict[str, str] = {
    "IN": "IND", "US": "USA", "CN": "CHN", "JP": "JPN", "ID": "IDN", "PH": "PHL",
    "BR": "BRA", "AU": "AUS", "CA": "CAN", "RU": "RUS", "GB": "GBR", "FR": "FRA",
    "DE": "DEU", "ES": "ESP", "IT": "ITA", "MX": "MEX", "CL": "CHL", "PE": "PER",
    "CO": "COL", "AR": "ARG", "ZA": "ZAF", "NG": "NGA", "EG": "EGY", "KE": "KEN",
    "PK": "PAK", "BD": "BGD", "LK": "LKA", "NP": "NPL", "TH": "THA", "VN": "VNM",
    "MY": "MYS", "KR": "KOR", "TR": "TUR", "IR": "IRN", "SA": "SAU", "NZ": "NZL",
    "NO": "NOR", "SE": "SWE", "GR": "GRC", "IS": "ISL", "PT": "PRT", "TW": "TWN",
    "MM": "MMR", "ET": "ETH", "MA": "MAR", "UA": "UKR", "PL": "POL", "SG": "SGP",
    "AE": "ARE", "CH": "CHE", "AT": "AUT", "NL": "NLD", "BE": "BEL", "FI": "FIN",
    "DK": "DNK", "IE": "IRL", "RO": "ROU", "HU": "HUN", "CZ": "CZE", "BG": "BGR",
    "EC": "ECU", "VE": "VEN", "BO": "BOL", "PY": "PRY", "UY": "URY", "GT": "GTM",
    "CU": "CUB", "HT": "HTI", "DO": "DOM", "JM": "JAM", "CR": "CRI", "PA": "PAN",
    "DZ": "DZA", "TN": "TUN", "LY": "LBY", "SD": "SDN", "TZ": "TZA", "UG": "UGA",
    "GH": "GHA", "CI": "CIV", "SN": "SEN", "CM": "CMR", "CD": "COD", "AO": "AGO",
    "MZ": "MOZ", "MG": "MDG", "PG": "PNG", "FJ": "FJI", "AF": "AFG", "IQ": "IRQ",
    "KZ": "KAZ", "UZ": "UZB", "MN": "MNG", "KH": "KHM", "LA": "LAO",
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def _point_in_ring(lon: float, lat: float, ring: List[List[float]]) -> bool:
    inside = False
    n = len(ring)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def point_in_geometry(lon: float, lat: float, geometry: Dict[str, Any]) -> bool:
    if not geometry:
        return False
    gtype = geometry.get("type")
    coords = geometry.get("coordinates") or []
    if gtype == "Polygon":
        if not coords or not _point_in_ring(lon, lat, coords[0]):
            return False
        for hole in coords[1:]:
            if _point_in_ring(lon, lat, hole):
                return False
        return True
    elif gtype == "MultiPolygon":
        for poly in coords:
            if poly and _point_in_ring(lon, lat, poly[0]):
                in_hole = any(_point_in_ring(lon, lat, h) for h in poly[1:])
                if not in_hole:
                    return True
    return False


async def resolve_iso3_from_name(name_or_code: str) -> Optional[str]:
    clean = (name_or_code or "").strip()
    if not clean:
        return None
    if len(clean) == 3 and clean.isalpha():
        return clean.upper()
    if len(clean) == 2 and clean.isalpha():
        return ISO2_TO_ISO3.get(clean.upper())
    low = clean.lower()
    if low in COUNTRY_NAME_TO_ISO3:
        return COUNTRY_NAME_TO_ISO3[low]
    # Fallback via REST Countries or Open-Meteo Geocoding
    geo = await search_locations(clean, count=3)
    for item in geo.get("results", []):
        cc = (item.get("country_code") or "").upper()
        if cc in ISO2_TO_ISO3:
            return ISO2_TO_ISO3[cc]
    return None


async def search_locations(query: str, count: int = 12) -> Dict[str, Any]:
    """Searches global locations (cities, districts, states, countries) via Open-Meteo Geocoding API."""
    q = (query or "").strip()
    if len(q) < 2:
        return {"query": q, "results": [], "provider": "Open-Meteo Geocoding API", "cached": False}

    cache_key = f"geocode:{q.lower()}:{count}"
    cached = get_cached(cache_key, allow_stale=False)
    if cached:
        return {
            **cached["payload"],
            "cached": True,
            "fetched_at_utc": cached["fetched_at_utc"],
        }

    res = await fetch_with_retry(
        GEOCODING_URL,
        params={"name": q, "count": min(25, max(1, count)), "language": "en", "format": "json"},
        timeout_seconds=10.0,
    )
    if not res or res.status_code != 200:
        stale = get_cached(cache_key, allow_stale=True)
        if stale:
            return {
                **stale["payload"],
                "cached": True,
                "is_stale": True,
                "fetched_at_utc": stale["fetched_at_utc"],
                "warning": "Provider unreachable; serving cached geocoding results.",
            }
        return {
            "query": q,
            "results": [],
            "provider": "Open-Meteo Geocoding API",
            "error": "Geocoding provider unavailable",
        }

    raw = res.json()
    results = []
    for r in raw.get("results") or []:
        cc = (r.get("country_code") or "").upper()
        results.append({
            "id": r.get("id"),
            "name": r.get("name"),
            "latitude": r.get("latitude"),
            "longitude": r.get("longitude"),
            "elevation": r.get("elevation"),
            "feature_code": r.get("feature_code"),
            "country_code": cc,
            "country_iso3": ISO2_TO_ISO3.get(cc),
            "country": r.get("country"),
            "continent": CONTINENT_BY_ISO2.get(cc, "Global"),
            "admin1": r.get("admin1"),
            "admin2": r.get("admin2"),
            "admin3": r.get("admin3"),
            "timezone": r.get("timezone"),
            "population": r.get("population"),
        })

    payload = {
        "query": q,
        "results": results,
        "provider": "Open-Meteo Geocoding API (GeoNames)",
        "fetched_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    set_cached(cache_key, "OPEN_METEO_GEOCODING", payload, ttl_seconds=86400, data_type="geocoding_reference")
    return {**payload, "cached": False}


async def fetch_admin_boundaries(iso3: str, level: str = "ADM1") -> Dict[str, Any]:
    """
    Fetches real administrative boundaries (ADM1 State/Province or ADM2 District/County)
    from geoBoundaries gbOpen API and caches them locally + in SQLite.
    Honesty rule: Never generates fake polygons when unavailable.
    """
    iso3_clean = (iso3 or "").strip().upper()
    level_clean = level.strip().upper()
    if level_clean not in ("ADM0", "ADM1", "ADM2"):
        level_clean = "ADM1"

    if len(iso3_clean) == 2 and iso3_clean in ISO2_TO_ISO3:
        iso3_clean = ISO2_TO_ISO3[iso3_clean]

    boundary_key = f"{iso3_clean}_{level_clean}"
    disk_file = GEO_CACHE_DIR / f"{boundary_key}.geojson"

    # Check SQLite boundary cache first
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT available, geojson_text, metadata_json, fetched_at_utc FROM geo_boundary_cache WHERE boundary_key = ? LIMIT 1;",
            (boundary_key,),
        )
        row = cur.fetchone()
        if row:
            meta = json.loads(row["metadata_json"] or "{}")
            if not row["available"]:
                return {
                    "available": False,
                    "iso3": iso3_clean,
                    "level": level_clean,
                    "source": "geoBoundaries gbOpen",
                    "reason": meta.get("reason", f"{level_clean} boundaries unavailable for {iso3_clean}."),
                    "geojson": None,
                }
            if disk_file.exists():
                gj = json.loads(disk_file.read_text(encoding="utf-8"))
                return {
                    "available": True,
                    "iso3": iso3_clean,
                    "level": level_clean,
                    "source": "geoBoundaries gbOpen",
                    "metadata": meta,
                    "geojson": gj,
                    "cached": True,
                }
            elif row["geojson_text"]:
                gj = json.loads(row["geojson_text"])
                return {
                    "available": True,
                    "iso3": iso3_clean,
                    "level": level_clean,
                    "source": "geoBoundaries gbOpen",
                    "metadata": meta,
                    "geojson": gj,
                    "cached": True,
                }
    finally:
        conn.close()

    # Fetch metadata from geoBoundaries API
    meta_url = f"{GEOBOUNDARIES_API}/{iso3_clean}/{level_clean}/"
    meta_res = await fetch_with_retry(meta_url, timeout_seconds=15.0, retries=2)

    if not meta_res or meta_res.status_code != 200:
        reason = f"Detailed {level_clean} administrative boundaries are unavailable in geoBoundaries gbOpen for {iso3_clean}."
        _save_boundary_cache(boundary_key, iso3_clean, level_clean, False, None, {"reason": reason})
        return {
            "available": False,
            "iso3": iso3_clean,
            "level": level_clean,
            "source": "geoBoundaries gbOpen",
            "reason": reason,
            "geojson": None,
        }

    try:
        meta = meta_res.json()
        gj_url = meta.get("simplifiedGeometryGeoJSON") or meta.get("gjDownloadURL")
        if not gj_url:
            raise ValueError("No GeoJSON URL returned by geoBoundaries")

        gj_res = await fetch_with_retry(gj_url, timeout_seconds=35.0, retries=2)
        if not gj_res or gj_res.status_code != 200:
            raise ValueError(f"Failed to download GeoJSON from {gj_url}")

        geojson = gj_res.json()
        # Keep only essential properties and compute centroids for fast UI selection
        features = []
        for idx, feat in enumerate(geojson.get("features", [])):
            props = feat.get("properties") or {}
            geom = feat.get("geometry")
            if not geom:
                continue
            centroid = _estimate_geometry_centroid(geom)
            features.append({
                "type": "Feature",
                "id": idx,
                "properties": {
                    "shapeName": props.get("shapeName") or props.get("NAME_1") or props.get("NAME_2") or f"Region {idx+1}",
                    "shapeISO": props.get("shapeISO") or "",
                    "shapeID": props.get("shapeID") or f"{boundary_key}_{idx}",
                    "shapeGroup": props.get("shapeGroup") or iso3_clean,
                    "shapeType": level_clean,
                    "centroid_lat": centroid[1],
                    "centroid_lon": centroid[0],
                },
                "geometry": geom,
            })

        cleaned_gj = {"type": "FeatureCollection", "features": features}
        disk_file.write_text(json.dumps(cleaned_gj), encoding="utf-8")

        summary_meta = {
            "boundaryYearRepresented": meta.get("boundaryYearRepresented"),
            "boundaryLicense": meta.get("boundaryLicense"),
            "boundarySource": meta.get("boundarySource-1"),
            "featureCount": len(features),
        }
        _save_boundary_cache(boundary_key, iso3_clean, level_clean, True, None, summary_meta)
        return {
            "available": True,
            "iso3": iso3_clean,
            "level": level_clean,
            "source": "geoBoundaries gbOpen",
            "metadata": summary_meta,
            "geojson": cleaned_gj,
            "cached": False,
        }
    except Exception as e:
        logger.warning("Failed fetching geoBoundaries %s: %s", boundary_key, e)
        reason = f"Could not retrieve {level_clean} boundary dataset for {iso3_clean}: {str(e)}"
        return {
            "available": False,
            "iso3": iso3_clean,
            "level": level_clean,
            "source": "geoBoundaries gbOpen",
            "reason": reason,
            "geojson": None,
        }


def _save_boundary_cache(
    boundary_key: str,
    iso3: str,
    level: str,
    available: bool,
    geojson_text: Optional[str],
    metadata: Dict[str, Any],
):
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO geo_boundary_cache (boundary_key, iso3, admin_level, source_name, available, geojson_text, metadata_json, fetched_at_utc)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(boundary_key) DO UPDATE SET
                available=excluded.available,
                geojson_text=excluded.geojson_text,
                metadata_json=excluded.metadata_json,
                fetched_at_utc=excluded.fetched_at_utc;
            """,
            (
                boundary_key,
                iso3,
                level,
                "geoBoundaries gbOpen",
                1 if available else 0,
                geojson_text,
                json.dumps(metadata),
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        conn.commit()
    finally:
        conn.close()


def _estimate_geometry_centroid(geom: Dict[str, Any]) -> Tuple[float, float]:
    gtype = geom.get("type")
    coords = geom.get("coordinates") or []
    ring = []
    if gtype == "Polygon" and coords:
        ring = coords[0]
    elif gtype == "MultiPolygon" and coords:
        # Pick largest ring by vertex count as representative mainland centroid
        largest = max((p[0] for p in coords if p), key=len, default=[])
        ring = largest
    if not ring:
        return (0.0, 0.0)
    lons = [pt[0] for pt in ring]
    lats = [pt[1] for pt in ring]
    return (round(sum(lons) / len(lons), 4), round(sum(lats) / len(lats), 4))


async def reverse_location_context(lat: float, lon: float) -> Dict[str, Any]:
    """
    Resolves geographic hierarchy (Continent > Country > State > District > City) for any (lat, lon)
    via OpenStreetMap Nominatim + active local hazards within 400km from SQLite.
    """
    global _last_nominatim_ts
    r_lat, r_lon = round(lat, 3), round(lon, 3)
    cache_key = f"revgeo:{r_lat}:{r_lon}"
    cached = get_cached(cache_key, allow_stale=False)
    hierarchy = None
    provider = "OpenStreetMap Nominatim"

    if cached:
        hierarchy = cached["payload"]
    else:
        # Respect Nominatim 1 req/sec rate limit
        elapsed = time.time() - _last_nominatim_ts
        if elapsed < 1.05:
            await asyncio.sleep(1.05 - elapsed)
        _last_nominatim_ts = time.time()

        res = await fetch_with_retry(
            NOMINATIM_REVERSE_URL,
            params={"lat": lat, "lon": lon, "format": "jsonv2", "zoom": 10, "addressdetails": 1},
            headers={"Accept-Language": "en"},
            timeout_seconds=10.0,
            retries=1,
        )
        if res and res.status_code == 200:
            data = res.json()
            addr = data.get("address") or {}
            cc = (addr.get("country_code") or "").upper()
            hierarchy = {
                "continent": CONTINENT_BY_ISO2.get(cc, "Global"),
                "country": addr.get("country"),
                "country_code": cc,
                "country_iso3": ISO2_TO_ISO3.get(cc),
                "state": addr.get("state") or addr.get("province") or addr.get("region"),
                "district": addr.get("state_district") or addr.get("county") or addr.get("district"),
                "city": addr.get("city") or addr.get("town") or addr.get("village") or addr.get("municipality"),
                "display_name": data.get("display_name"),
            }
            set_cached(cache_key, "OSM_NOMINATIM", hierarchy, ttl_seconds=86400 * 7, data_type="reverse_geocoding")

    # Query nearby hazards from SQLite within ~4 degrees (~440km)
    conn = get_db_connection()
    nearby = []
    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT event_id, hazard_type, title, lat, lon, severity_score, severity_level, magnitude_or_value, unit, timestamp_utc, source, region
            FROM hazards
            WHERE lat BETWEEN ? AND ? AND lon BETWEEN ? AND ?
            ORDER BY severity_score DESC
            LIMIT 40;
            """,
            (lat - 4.0, lat + 4.0, lon - 4.0, lon + 4.0),
        )
        for row in cur.fetchall():
            d = dict(row)
            dist = haversine_km(lat, lon, d["lat"], d["lon"])
            if dist <= 400.0:
                d["distance_km"] = round(dist, 1)
                nearby.append(d)
    finally:
        conn.close()

    return {
        "latitude": lat,
        "longitude": lon,
        "hierarchy": hierarchy,
        "nearby_hazards_400km": nearby,
        "nearby_count": len(nearby),
        "provider": provider,
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
    }


def get_country_hazard_summary() -> List[Dict[str, Any]]:
    """Aggregates active hazard metrics by region and extracts country mentions from titles/metadata."""
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("""
            SELECT region, COUNT(*) as count, AVG(severity_score) as avg_severity, MAX(severity_score) as max_severity
            FROM hazards
            GROUP BY region
            ORDER BY count DESC;
        """)
        return [
            {
                "region": r["region"],
                "count": r["count"],
                "avg_severity": round(float(r["avg_severity"] or 0.0), 1),
                "max_severity": round(float(r["max_severity"] or 0.0), 1),
            }
            for r in cur.fetchall()
        ]
    finally:
        conn.close()
