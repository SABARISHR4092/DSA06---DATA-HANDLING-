import logging
import asyncio
from contextlib import asynccontextmanager
from typing import Optional, List
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime, timezone, timedelta

from backend.app.config import settings
from backend.app.database import init_db, get_db_connection
from backend.app.services.broadcaster import broadcaster
from backend.app.services import analytics
from backend.app.routers import geo, weather, environment, analytics_v2, monitoring, system_v2
from backend.app.ingestion.scheduler import (
    start_scheduler,
    scheduler,
    run_initial_ingest,
    get_data_quality_report
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("earthwatch.main")

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing EarthWatch Global Hazard Monitoring System...")
    init_db()
    start_scheduler()
    asyncio.create_task(run_initial_ingest())
    yield
    logger.info("Shutting down EarthWatch scheduler...")
    if scheduler.running:
        scheduler.shutdown()

app = FastAPI(
    title="EarthWatch V3 API",
    description="Global Earth, Live Weather, Climate & Multi-Hazard Intelligence Platform",
    version="3.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(geo.router)
app.include_router(weather.router)
app.include_router(environment.router)
app.include_router(analytics_v2.router)
app.include_router(monitoring.router)
app.include_router(system_v2.router)

# ----------------- WebSocket Live Stream -----------------
@app.websocket("/ws/live")
async def websocket_live_endpoint(websocket: WebSocket):
    await broadcaster.connect(websocket)
    try:
        while True:
            # Keep connection alive; clients can send ping/heartbeats
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text('{"type": "pong"}')
    except WebSocketDisconnect:
        broadcaster.disconnect(websocket)
    except Exception as e:
        logger.debug("WebSocket error: %s", e)
        broadcaster.disconnect(websocket)

# ----------------- REST Hazard Endpoints -----------------
@app.get("/api/hazards")
def get_hazards(
    hazard_types: Optional[str] = Query(None, description="Comma-separated hazard types"),
    min_severity: Optional[float] = Query(None, description="Minimum severity score (0-100)"),
    severity_levels: Optional[str] = Query(None, description="Comma-separated levels (low,moderate,high,extreme)"),
    time_window: Optional[str] = Query("24h", description="24h, 7d, 30d, all"),
    region: Optional[str] = Query(None, description="Geographic region"),
    sources: Optional[str] = Query(None, description="Comma-separated data sources"),
    start_date: Optional[str] = Query(None, description="ISO start date/timestamp"),
    end_date: Optional[str] = Query(None, description="ISO end date/timestamp"),
    bbox: Optional[str] = Query(None, description="min_lon,min_lat,max_lon,max_lat"),
    search: Optional[str] = Query(None, description="Search keyword in title or region"),
    limit: int = Query(1500, le=5000)
):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    query = "SELECT * FROM hazards WHERE 1=1"
    params = []
    
    if hazard_types:
        types_list = [t.strip() for t in hazard_types.split(",") if t.strip()]
        if types_list:
            placeholders = ",".join(["?"] * len(types_list))
            query += f" AND hazard_type IN ({placeholders})"
            params.extend(types_list)
            
    if min_severity is not None:
        query += " AND severity_score >= ?"
        params.append(min_severity)
        
    if severity_levels:
        levels_list = [l.strip().lower() for l in severity_levels.split(",") if l.strip()]
        if levels_list:
            placeholders = ",".join(["?"] * len(levels_list))
            query += f" AND severity_level IN ({placeholders})"
            params.extend(levels_list)

    if sources:
        src_list = [s.strip() for s in sources.split(",") if s.strip()]
        if src_list:
            placeholders = ",".join(["?"] * len(src_list))
            query += f" AND source IN ({placeholders})"
            params.extend(src_list)

    if start_date:
        query += " AND timestamp_utc >= ?"
        params.append(start_date)
    if end_date:
        end_bound = end_date + "T23:59:59Z" if len(end_date) == 10 else end_date
        query += " AND timestamp_utc <= ?"
        params.append(end_bound)
    elif time_window and time_window != "all":
        now_dt = datetime.now(timezone.utc)
        if time_window == "24h":
            since = (now_dt - timedelta(days=1)).isoformat()
        elif time_window == "7d":
            since = (now_dt - timedelta(days=7)).isoformat()
        elif time_window == "30d":
            since = (now_dt - timedelta(days=30)).isoformat()
        else:
            since = (now_dt - timedelta(days=1)).isoformat()
        query += " AND timestamp_utc >= ?"
        params.append(since)
        
    if region and region != "All" and region != "Global":
        query += " AND region = ?"
        params.append(region)

    if bbox:
        try:
            parts = [float(x) for x in bbox.split(",")]
            if len(parts) == 4:
                min_lon, min_lat, max_lon, max_lat = parts
                query += " AND lon BETWEEN ? AND ? AND lat BETWEEN ? AND ?"
                params.extend([min_lon, max_lon, min_lat, max_lat])
        except ValueError:
            pass
        
    if search:
        query += " AND (title LIKE ? OR region LIKE ?)"
        term = f"%{search.strip()}%"
        params.extend([term, term])
        
    query += " ORDER BY timestamp_utc DESC LIMIT ?"
    params.append(limit)
    
    cursor.execute(query, params)
    rows = cursor.fetchall()
    conn.close()
    
    return [dict(r) for r in rows]

@app.get("/api/hazards/{event_id}")
def get_hazard_detail(event_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM hazards WHERE event_id = ? LIMIT 1;", (event_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Hazard event not found")
    return dict(row)

# ----------------- Analytics Endpoints -----------------
@app.get("/api/analytics/kpis")
def get_kpis():
    return analytics.get_kpis()

@app.get("/api/analytics/timeseries")
def get_timeseries(time_window: str = "7d"):
    return analytics.get_time_series(time_window)

@app.get("/api/analytics/scatter")
def get_scatter():
    return analytics.get_scatter_magnitude_depth()

@app.get("/api/analytics/radar")
def get_radar():
    return analytics.get_continent_radar()

@app.get("/api/analytics/sankey")
def get_sankey():
    return analytics.get_sankey_data()

@app.get("/api/analytics/hierarchy")
def get_hierarchy():
    return analytics.get_hierarchy_data()

@app.get("/api/analytics/calendar")
def get_calendar():
    return analytics.get_calendar_heatmap_data()

# ----------------- Data Quality & System Health -----------------
@app.get("/api/data-quality")
def get_data_quality():
    return get_data_quality_report()

@app.get("/api/health")
def get_health():
    return {
        "status": "healthy",
        "service": "EarthWatch V3 Backend",
        "version": "3.0.0",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "scheduler_active": scheduler.running if scheduler else False
    }

# ----------------- Static Frontend Mounting (Production / Unified Mode) -----------------
from pathlib import Path
from fastapi.staticfiles import StaticFiles

frontend_dist = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if frontend_dist.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dist), html=True), name="frontend")
    logger.info("Mounted production frontend from %s", frontend_dist)
