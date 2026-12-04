# EarthWatch: Real-Time Multi-Hazard Monitoring and Visualization of Global Natural Hazards

**EarthWatch** is an interactive 3D global disaster and natural hazard monitoring dashboard built for a Data Handling and Visualization capstone. It continuously ingests, normalizes, dedupes, and correlates worldwide natural hazard activity across 7 open live APIs into a standardized spatial-temporal schema, streaming updates to a WebGL 3D Earth and an analytics command center.

---

## Architecture Diagram

```mermaid
flowchart TD
    subgraph DataSources["Live Open Data Sources (No Scraping)"]
        S1["USGS GeoJSON Feed<br/>(Earthquakes, M1.0+)"]
        S2["NASA FIRMS VIIRS<br/>(Active Wildfire Hotspots)"]
        S3["NASA EONET v3<br/>(Volcanoes, Storms, Ice, Floods)"]
        S4["GDACS Live Alert API<br/>(Cyclones, Floods, Droughts, Tsunamis)"]
        S5["Open-Meteo Forecast API<br/>(Monsoon Belts & Extreme Weather)"]
        S6["Open-Meteo Flood API<br/>(Major River Basin Discharge)"]
        S7["Open-Meteo AQI API<br/>(PM2.5, PM10, AQI Hotspots)"]
    end

    subgraph BackendEngine["EarthWatch Backend (Python 3.14 + FastAPI)"]
        Scheduler["APScheduler Async Jobs<br/>(Granular Polling Schedules)"]
        HTTPClient["HTTPX Async Client<br/>(Retries + Exponential Backoff)"]
        ETL["Pandas Normalization Engine<br/>- Deduplication by Event ID & Coords<br/>- Null Imputation & Type Casting<br/>- ISO 8601 UTC Standardization<br/>- Continent / Basin Attribution"]
        RuleEngine["Rule-Based Severity Scorer<br/>(severity_rules.json -> 0 to 100)"]
        DB[(SQLite Persistent Storage<br/>earthwatch.db)]
        Broadcaster["WebSocket Broadcaster<br/>(Real-Time Sub-Second Push)"]
        REST["FastAPI REST Endpoints<br/>(/api/hazards, /api/analytics, /api/data-quality)"]
    end

    subgraph Frontend["Mission Control UI (React 19 + TypeScript + Vite)"]
        Globe3D["Globe.gl (Three.js WebGL)<br/>- Pulsing Ripple Rings (Quakes)<br/>- Glowing Hotspots (Wildfires)<br/>- 3D Hex-Bin Density Columns<br/>- Day/Night Terminator<br/>- Time-Lapse Playback Replay"]
        Analytics["Apache ECharts Analytics Deck<br/>- KPI Cards & Risk Index Gauge<br/>- Multi-Hazard Time-Series Line<br/>- Stacked Area Hazard Mix<br/>- Top Regions Bar Chart<br/>- Depth-Magnitude Scatter & Histogram<br/>- Continental Radar Profile<br/>- Geographic Sunburst / Treemap<br/>- Calendar Density Heatmap<br/>- Hazard Flow Sankey Diagram<br/>- Regional Risk Choropleth"]
        AlertEngine["Alert Ticker & Audio Chime<br/>(Web Audio API Siren for Extreme Threats)"]
        DataQuality["Data Quality & ETL Monitor<br/>(Latency, Dups, Nulls, Next Refresh Countdown)"]
    end

    DataSources -->|Async HTTP Polling| HTTPClient
    Scheduler --> HTTPClient
    HTTPClient --> ETL
    ETL --> RuleEngine
    RuleEngine --> DB
    DB --> Broadcaster
    DB --> REST
    Broadcaster -->|WebSocket Push| AlertEngine
    Broadcaster -->|Live Events| Globe3D
    REST --> Globe3D
    REST --> Analytics
    REST --> DataQuality
```

---

## Data-Flow Diagram

```mermaid
sequenceDiagram
    autonumber
    participant API as External Live APIs
    participant SCHED as APScheduler & HTTPX
    participant ETL as Pandas Normalizer
    participant RULES as Severity Classifier
    participant DB as SQLite DB
    participant WS as WebSocket Broadcaster
    participant UI as React 3D Dashboard

    loop Scheduled Source Poll (1m to 60m)
        SCHED->>API: GET Live Feed (e.g. USGS GeoJSON, GDACS, Open-Meteo)
        API-->>SCHED: Raw JSON / CSV / XML Payload
        SCHED->>ETL: Pass raw events to ETL Pipeline
        ETL->>ETL: Deduplicate, parse UTC timestamps, patch nulls
        ETL->>RULES: Evaluate physical metrics (mag, FRP, discharge, AQI)
        RULES-->>ETL: Return normalized severity_score (0-100) & severity_level
        ETL->>DB: Upsert records & log ETL metrics (dups, nulls, latency)
        alt Severity >= 80 or Extreme Level
            DB->>WS: Push EMERGENCY_ALERT payload
            WS-->>UI: Trigger flashing ticker & Web Audio synthesizer siren
        else Standard Event
            DB->>WS: Push HAZARD_UPDATE payload
            WS-->>UI: Real-time marker update on 3D Globe
        end
    end
    UI->>DB: REST Query: /api/hazards, /api/analytics, /api/data-quality
    DB-->>UI: Historical aggregates, KPIs & chart series
```

---

## Quickstart: One-Command Run Instructions

### Option 1: PowerShell (Windows)
```powershell
.\scripts\start.ps1
```
This launcher checks prerequisites, launches the FastAPI backend on port 8000, launches Vite on port 5173, and opens both cleanly.

### Option 2: Unified Single-Command Mode
Because the production frontend is pre-built into `frontend/dist`, you can also launch the complete full-stack app with a single command:
```powershell
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8055
```
Open **`http://localhost:8055`** in your browser to access the entire full-stack dashboard.

---

## Standalone API Verification Test Suite

EarthWatch includes an automated test script that queries each live external API independently, runs data normalization, tests database insertion, and prints record counts, latency, and sample events:

```powershell
python backend/app/test_apis.py
```

### Live Test Output Sample
```
===========================================================================
EARTHWATCH GLOBAL HAZARD INGESTION SUITE - LIVE API HEALTH CHECK
===========================================================================
Source / API                         | Status     | Records  | Latency   | Dups  
---------------------------------------------------------------------------
1. USGS Earthquakes                  | healthy    | 228      | 1763.2ms | 0     
2. NASA FIRMS Wildfires              | demo_mode  | 10       |    0.0ms | 0     
3. NASA EONET v3 Natural Events      | healthy    | 46       | 2756.3ms | 0     
4. GDACS Disaster Alerts             | healthy    | 81       | 2570.4ms | 0     
5. Open-Meteo Weather / Derived Monsoon | healthy    | 9        | 14195.8ms | 0     
6. Open-Meteo Global River Floods    | healthy    | 4        | 6104.0ms | 0     
7. Open-Meteo Air Quality & Smoke    | healthy    | 8        | 7480.8ms | 0     
---------------------------------------------------------------------------
TOTAL INGESTED ACTIVE HAZARDS: 386
===========================================================================
```

---

## Unified Data Schema

All heterogeneous events are mapped to this database model in SQLite:

| Field | Type | Description |
| :--- | :--- | :--- |
| `event_id` | `VARCHAR(128)` | Primary Key (`{source}_{id}`) |
| `hazard_type` | `VARCHAR(32)` | Enum: `earthquake`, `wildfire`, `cyclone`, `flood`, `volcano`, `severe_storm`, `monsoon_rain`, `air_quality`, `tsunami`, `landslide`, `drought` |
| `title` | `VARCHAR(255)` | Human-readable event description |
| `lat`, `lon` | `REAL` | Coordinates in decimal degrees (WGS84) |
| `severity_score` | `REAL` | Normalized score between 0.0 and 100.0 |
| `severity_level` | `VARCHAR(16)` | Category: `low` (<30), `moderate` (30–59), `high` (60–79), `extreme` (>=80) |
| `magnitude_or_value` | `REAL` | Primary numeric metric (magnitude, FRP, discharge, AQI) |
| `unit` | `VARCHAR(24)` | Measurement unit (`mag`, `MW`, `mm/h`, `AQI`, `m³/s`, `km/h`) |
| `timestamp_utc` | `VARCHAR(32)` | ISO 8601 UTC timestamp (`YYYY-MM-DDTHH:MM:SSZ`) |
| `source` | `VARCHAR(32)` | Source code (`USGS`, `NASA_FIRMS`, `NASA_EONET`, `GDACS`, `OPEN_METEO`) |
| `raw_url` | `TEXT` | Official deep link to source advisory bulletin |
| `region` | `VARCHAR(64)` | Continent or macro-geographic zone |
| `metadata_json` | `TEXT` | Additional attributes (depth km, tsunami flag, basin name, etc.) |
| `created_at` | `VARCHAR(32)` | Ingestion timestamp for data lineage |

---

## Honest Scope & Methodology

1. **Near Real-Time Monitoring vs. Prediction**:
   EarthWatch monitors and visualizes active and emerging hazards in near real time based on official scientific telemetry feeds. It is an operational situational awareness dashboard, not a predictive machine learning model for earthquake or cyclone forecasting.
2. **Satellite Active Fire Latency**:
   NASA FIRMS active fire detections are derived from polar-orbiting satellite passes (VIIRS aboard S-NPP and NOAA-20). Detections lag real-world fire ignitions by approximately 2 to 4 hours due to orbital cadence and downlinking.
3. **Derived Monsoon Activity**:
   No single authoritative global API publishes a live "monsoon feed." In EarthWatch, monsoon activity is derived from real-time precipitation intensity and convective squalls polled across historically bounded monsoon basins (South Asia, Southeast Asia, West Africa, the Amazon, and Northern Australia).
4. **Rule-Based Severity Classification**:
   Hazard severity scores (0 to 100) are computed deterministically through domain-standard rules documented in `backend/app/rules/severity_rules.json` (Richter scale logarithmic scaling, Fire Radiative Power, GDACS impact matrices, and EPA AQI categories) rather than arbitrary metrics.
5. **Resilient Offline / Demo Mode**:
   If an external service is unreachable or rate-limited, EarthWatch transparently provides cached baseline records and clearly flags the data quality status as `DEMO_MODE` in the user interface.

---

## 3D Visualizations & 2D Analytics Capabilities

- **3D Globe (WebGL)**:
  - Pulsing ripple rings for earthquakes (radius proportional to magnitude, color proportional to focal depth).
  - Glowing active wildfire point clouds.
  - 3D Hex-bin density columns representing regional hazard concentration.
  - Day/night terminator line and atmosphere glow.
  - Interactive click inspector cards with external source bulletins.
  - Historical time-lapse playback slider with 1x, 5x, 10x speed multipliers.
- **2D Mission Control Analytics**:
  - **KPI Cards**: Active events, max quake, 24h fires, active alerts, top region, risk index.
  - **Global Risk Gauge**: 0–100 composite index.
  - **Time-Series Chart**: Line chart of hazard frequency over time.
  - **Hazard Mix Chart**: Stacked area chart showing hazard composition evolution.
  - **Top Regions**: Horizontal bar chart of most impacted continents and basins.
  - **Scatter Plot**: Crustal depth vs. magnitude with depth inverted downward.
  - **Radar Profile**: Continental multi-hazard balance radar.
  - **Hierarchy Sunburst**: Continental and category drilldown.
  - **Calendar Heatmap**: 90-day daily event density matrix.
  - **Sankey Diagram**: Multi-stage flow from Hazard Type $\rightarrow$ Severity Level $\rightarrow$ Continent.
  - **Live Alert Ticker**: Real-time scrolling threat banner with Web Audio emergency siren.
  - **Data Quality Monitor**: Live refresh countdown, ingested record counts, duplicates removed, and API response latencies.
