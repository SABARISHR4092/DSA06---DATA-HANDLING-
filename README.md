# EarthWatch V3: Global Earth, Live Weather, Climate & Multi-Hazard Intelligence Platform

![EarthWatch Dashboard](earthwatch_dashboard.png)

> **Real-time 3D global natural hazard monitoring, live weather intelligence, climate analytics, and multi-source ETL visualization platform.**

---

## 1. Project Overview

**EarthWatch V3** is a full-stack geospatial monitoring and data visualization platform built as a **Data Handling and Visualization (DHV)** capstone project. It continuously ingests, cleans, normalizes, deduplicates, scores, and correlates live global natural hazard telemetry across **7 scheduled open scientific APIs**—alongside on-demand weather, climate, marine, satellite, and space-weather services—into a unified spatial-temporal SQLite schema.

Updates are streamed in real time over WebSockets to an interactive **WebGL 3D Earth** (`Globe.gl` / `Three.js`), **2D MapLibre world maps**, and a multi-page **Apache ECharts Mission Control** dashboard covering exploration, weather, environment, hazards, analytics, and system observability.

---

## 2. Problem Statement

Global natural hazard data is fragmented across dozens of heterogeneous public agencies, each publishing different formats (GeoJSON, CSV, XML, JSON), coordinate conventions, timestamps (epoch ms vs. local strings), and severity scales (Richter magnitude, Fire Radiative Power, river discharge, AQI, wind gusts). Analysts, students, and emergency awareness teams lack a unified, transparent, real-time situational awareness interface that combines automated ETL data cleaning, standardized severity scoring, historical replay, and interactive 3D/2D analytics in one place.

---

## 3. Objectives

- Aggregate near real-time hazard data from authoritative open scientific feeds without web scraping.
- Build a fault-tolerant **Pandas ETL pipeline** that handles deduplication, null imputation, ISO 8601 UTC standardization, and macro-region attribution while tracking data-quality metrics per run.
- Apply a **transparent, rule-based severity scorer** (0–100) defined in JSON rather than arbitrary black-box weights.
- Persist unified events, data-quality logs, API cache entries, geographic boundaries, alert rules, and report history in SQLite.
- Deliver low-latency **WebSocket live streaming**, threshold alerts, and interactive **3D WebGL + 2D ECharts** visualizations across weather, climate, environmental, and hazard domains.
- Support single-command local execution and containerized cloud deployment via Docker, Render, Railway, and GitHub Actions.

---

## 4. Key Features

### Real-Time Ingestion & Data Quality
- **7 Scheduled Async Pipelines** (APScheduler + HTTPX with retry/backoff): USGS Earthquakes, NASA FIRMS VIIRS Wildfires, NASA EONET v3, GDACS Disaster Alerts, Open-Meteo Weather/Monsoon, Open-Meteo River Flood, and Open-Meteo Air Quality.
- **Pandas Normalization Engine**: Deduplication by `event_id` (or coordinates + timestamp), null tracking/imputation, UTC ISO 8601 timestamp parsing, and continent/basin attribution.
- **Live Data Quality Monitor**: Per-source status (`healthy`, `demo_mode`, `error`), records ingested, duplicates removed, nulls patched, API latency, and next-refresh countdowns.
- **Offline / Rate-Limit Resilience**: Automatic fallback to baseline/cached records when `NASA_FIRMS_MAP_KEY` is omitted or external feeds are temporarily unavailable, flagged clearly as `demo_mode`.

### Interactive 3D & 2D Geospatial Views
- **3D WebGL Globe (`Globe.gl` / `Three.js`)**: Pulsing earthquake ripple rings, wildfire hotspots, 3D hex-bin density columns, atmosphere glow, click inspector modals with official advisory links, and historical time-lapse playback (`1x`, `5x`, `10x`).
- **2D World Map (`MapLibre GL` + `world-atlas` / `topojson-client`)**: Interactive layered hazard mapping and regional boundary overlays.
- **Global Weather Map & Live Weather Monitor**: Real-time weather grid, hourly/multi-day forecasts, and side-by-side multi-city comparison.

### Mission Control Analytics & Specialized Domains
- **Apache ECharts Analytics Deck**: KPI summary cards, 0–100 Global Risk Gauge, Regional Risk Profile, Multi-Hazard Time-Series, Stacked Area Hazard Mix, Top Affected Regions Bar Chart, Continental Hazard Radar, Depth-vs-Magnitude Scatter, Hazard-to-Severity-to-Region Sankey Diagram, Geographic Sunburst Hierarchy, and Daily Hazard Density Calendar Heatmap.
- **Environment & Monitoring Modules**: Climate Explorer & Climate Change Trends, Monsoon Rainfall Monitor, Cyclone Tracker, Flood & Drought Monitor, Air Quality & Smoke, Ocean/Marine Telemetry, NASA GIBS Satellite Intel, and NOAA SWPC Space Weather.
- **Hazard Domain Views & Time Machine**: Dedicated views for Earthquakes, Wildfires, Extreme Weather, Tsunamis, and Geological events, plus multi-hazard correlation, risk/impact analysis, period comparison, and DHV pipeline showcase.
- **Alert Center & Reporting**: Real-time scrolling threat ticker with Web Audio API siren for extreme events (`severity_score >= 80`), custom configurable alert rules, PDF report export (`jsPDF`), and persistent cache controls.

---

## 5. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.12+ (tested with 3.14), FastAPI, Uvicorn, Pydantic v2, WebSockets |
| **ETL & Scheduling** | Pandas, NumPy, python-dateutil, HTTPX (async), APScheduler |
| **Database & Caching** | SQLite (`earthwatch.db`), persistent TTL API cache, GeoJSON boundary cache |
| **Frontend** | React 18, TypeScript 5, Vite 5, Tailwind CSS 4, Lucide React |
| **Visualization** | Globe.gl, Three.js (WebGL), MapLibre GL, Apache ECharts (`echarts-for-react`), TopoJSON / `world-atlas`, jsPDF |
| **DevOps & Deployment** | Docker (multi-stage build), GitHub Actions CI/CD (GHCR), Render (`render.yaml`), Railway (`railway.toml`) |
| **Open Data APIs** | USGS, NASA FIRMS, NASA EONET v3, NASA GIBS, GDACS, Open-Meteo (Forecast, Archive, Flood, AQ, Marine, Geocoding), NOAA SWPC & NHC, geoBoundaries, OpenStreetMap Nominatim |

---

## 6. System Architecture

### Component Architecture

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

    subgraph BackendEngine["EarthWatch Backend (Python + FastAPI)"]
        Scheduler["APScheduler Async Jobs<br/>(60s to 3600s Intervals)"]
        HTTPClient["HTTPX Async Client<br/>(Retries + Exponential Backoff)"]
        ETL["Pandas Normalization Engine<br/>- Deduplication by Event ID / Coords<br/>- Null Imputation & Type Casting<br/>- ISO 8601 UTC Standardization<br/>- Continent / Basin Attribution"]
        RuleEngine["Rule-Based Severity Scorer<br/>(severity_rules.json -> 0 to 100)"]
        DB[("SQLite Persistent Storage<br/>earthwatch.db")]
        Broadcaster["WebSocket Broadcaster<br/>(/ws/live Real-Time Push)"]
        REST["FastAPI REST Routers<br/>(Hazards, Analytics, Weather, Geo, Environment, Monitoring, System)"]
    end

    subgraph Frontend["Mission Control UI (React 18 + TypeScript + Vite)"]
        Globe3D["Globe.gl / Three.js 3D Globe<br/>& MapLibre GL 2D World Map"]
        Analytics["Apache ECharts Analytics Deck<br/>(KPIs, Gauge, Time-Series, Radar, Scatter, Sankey, Sunburst, Heatmap)"]
        Domains["Weather, Climate, Environment,<br/>Hazard Domains & Time Machine"]
        AlertEngine["Alert Ticker & Web Audio Chime<br/>(Extreme Threats >= 80)"]
        DataQuality["Data Quality & ETL Monitor<br/>(Latency, Dups, Nulls, Countdown)"]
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
    REST --> Domains
    REST --> DataQuality
```

### Data-Flow Sequence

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

    loop Scheduled Source Poll (60s to 3600s)
        SCHED->>API: GET Live Feed (USGS, EONET, GDACS, Open-Meteo, FIRMS)
        API-->>SCHED: Raw JSON / CSV / XML Payload
        SCHED->>ETL: Pass raw events to ETL Pipeline
        ETL->>ETL: Deduplicate, parse UTC timestamps, patch nulls, assign region
        ETL->>RULES: Evaluate physical metrics (mag, FRP, discharge, AQI, wind)
        RULES-->>ETL: Return severity_score (0-100) & severity_level
        ETL->>DB: Upsert records & log ETL quality metrics
        alt Severity >= 80 or Extreme Level
            DB->>WS: Push emergency alert payload
            WS-->>UI: Trigger flashing ticker & Web Audio siren
        else Standard Event
            DB->>WS: Push hazard update payload
            WS-->>UI: Real-time update on 3D Globe & charts
        end
    end
    UI->>DB: REST Query (/api/hazards, /api/analytics/*, /api/data-quality)
    DB-->>UI: Historical aggregates, KPIs & chart series
```

> Full endpoint documentation, scoring formulas, and database schemas are available in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 7. Project Folder Structure

```text
EarthWatch/
├── .github/workflows/
│   └── deploy.yml                  # CI/CD: frontend build, backend test, Docker build & GHCR push
├── backend/
│   ├── .env.example                # Environment variable template (safe placeholders)
│   ├── requirements.txt            # Python backend dependencies
│   ├── data/
│   │   └── earthwatch.db           # SQLite database (hazards, logs, cache, rules, reports)
│   └── app/
│       ├── main.py                 # FastAPI entrypoint, WebSocket stream, static dist mount
│       ├── config.py               # Environment & polling interval configuration
│       ├── database.py             # SQLite schema initialization, upsert & logging helpers
│       ├── models.py               # Pydantic models
│       ├── test_apis.py            # Standalone live API health & ETL test suite
│       ├── rules/
│       │   └── severity_rules.json # Deterministic domain-based severity thresholds
│       ├── ingestion/              # Async feed fetchers, normalizer & APScheduler jobs
│       ├── routers/                # geo, weather, environment, monitoring, analytics_v2, system_v2
│       └── services/               # analytics, classifier, broadcaster, cache & domain services
├── docs/
│   └── ARCHITECTURE.md             # Detailed technical architecture & full API reference
├── frontend/
│   ├── index.html
│   ├── package.json                # React 18, TypeScript, Vite, ECharts, Globe.gl, MapLibre GL
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   ├── vite.config.ts              # Dev proxy (/api, /ws -> localhost:8055)
│   ├── public/textures/            # Earth blue marble, night, clouds, topology & water textures
│   └── src/
│       ├── App.tsx                 # Multi-page Mission Control router
│       ├── context/HazardContext.tsx
│       ├── services/               # REST API client & WebSocket client
│       ├── components/
│       │   ├── analytics/          # ECharts suite, KPIs, Time Machine, DHV Showcase, Data Quality
│       │   ├── audio/              # Web Audio alert synthesizer
│       │   ├── environment/        # Climate, Cyclone, Flood/Drought, Monsoon, Satellite
│       │   ├── globe/              # 3D WebGL Globe viewer, controls & event detail modal
│       │   ├── hazards/            # Domain views (quakes, wildfires, storms, tsunamis, geo)
│       │   ├── layout/             # Header, Sidebar, FilterBar, AlertTicker
│       │   ├── maps/               # 2D MapLibre GL world map
│       │   ├── monitoring/         # Air quality, marine & space weather monitors
│       │   ├── system/             # Alert Center, Reports, Data Health, Settings
│       │   └── weather/            # Live weather monitor, global map, city comparison
│       ├── styles/
│       ├── types/
│       └── utils/
├── scripts/
│   ├── start.ps1                   # Single-command PowerShell launcher (port 8055)
│   ├── start.bat                   # Dual-server dev launcher (backend 8000, Vite 5173)
│   ├── show_capstone_module2.py    # DHV ETL cleaning & schema inspection script
│   └── capture_screenshot.cjs      # Headless screenshot capture helper
├── Dockerfile                      # Multi-stage Node 20 + Python 3.12 production container
├── .dockerignore
├── .gitignore
├── LICENSE                         # MIT License
├── railway.toml                    # Railway deployment config
├── render.yaml                     # Render Blueprint deployment config
├── run.bat                         # Windows unified launcher (port 8055)
├── earthwatch_dashboard.png        # Dashboard UI preview screenshot
├── earthwatch_fullpage.png         # Full-page dashboard capture
└── README.md
```

---

## 8. Installation Instructions

### Prerequisites
- **Python 3.10+** (tested with Python 3.12 in Docker/CI and Python 3.14 on Windows)
- **Node.js 20+** and **npm**
- *(Optional)* Free **NASA FIRMS Map Key** from https://firms.modaps.eosdis.nasa.gov/api/map_key/ for live satellite fire CSV feeds.

### Setup Steps

1. **Clone the repository**
   ```bash
   git clone https://github.com/sabarishramesh/earthwatch-global-hazard-monitor.git
   cd earthwatch-global-hazard-monitor
   ```

2. **Configure environment variables (optional)**
   ```bash
   cp backend/.env.example backend/.env
   ```
   Edit `backend/.env` if you want to supply `NASA_FIRMS_MAP_KEY` or adjust polling intervals. Leaving `NASA_FIRMS_MAP_KEY` empty runs wildfire ingestion cleanly in fallback `demo_mode`.

3. **Install backend dependencies**
   ```bash
   pip install -r backend/requirements.txt
   ```

4. **Install frontend dependencies & build**
   ```bash
   cd frontend
   npm ci
   npm run build
   cd ..
   ```

---

## 9. Execution Instructions

### Option A: Windows Unified Launcher
Double-click `run.bat` or run:
```powershell
.\scripts\start.ps1
```
Starts the FastAPI + Uvicorn server on **`http://localhost:8055`** (serving both the API and built frontend) and automatically opens your browser once `/api/health` responds.

### Option B: Manual Unified Command (Cross-Platform)
Ensure `frontend/dist` is built (`cd frontend && npm run build`), then run:
```bash
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8055
```
- **Dashboard:** `http://localhost:8055`
- **API Docs (Swagger):** `http://localhost:8055/docs`
- **Health Check:** `http://localhost:8055/api/health`

### Option C: Development Mode (Hot Reload)
Terminal 1 (Backend on port `8055` to match `frontend/vite.config.ts` proxy):
```bash
python -m uvicorn backend.app.main:app --reload --port 8055
```
Terminal 2 (Frontend Vite dev server on port `5173`):
```bash
cd frontend
npm run dev
```
Open `http://localhost:5173`.

### Option D: Docker Container
```bash
docker build -t earthwatch-v3 .
docker run -p 8055:8055 -e DEMO_MODE=False earthwatch-v3
```

---

## 10. Usage Guide

1. **Global Filters (Top Bar):** Filter events by time window (`24H`, `7D`, `30D`, `ALL`), hazard type chips, macro-region, minimum severity slider (`0–100`), and keyword search.
2. **Navigation Sidebar:** Switch between:
   - *Core Exploration:* Overview, 3D Globe, 2D World Map, Global Weather Map
   - *Weather:* Live Weather Monitor, City Comparison, Monsoon & Rainfall, Cyclones & Storms
   - *Environment:* Climate Explorer, Climate Change, River Floods, Drought & Vegetation, Air Quality, Ocean & Marine, Satellite Intel, Space Weather
   - *Natural Hazards:* Earthquakes, Wildfires, Extreme Weather, Tsunamis, Geological
   - *Analytics:* Global/Regional Analytics, Multi-Hazard Correlation, Risk & Impact, Time Machine, DHV Showcase
   - *System:* Alert Center, Environmental Reports, Data Source Health, Settings
3. **Interactive Event Inspection:** Click any marker on the 3D globe or 2D map to open the event detail modal with coordinates, depth/FRP/AQI/discharge metadata, severity classification, and direct link to the official source bulletin.
4. **Time-Lapse Replay:** Use the playback controls beneath the 3D globe to replay historical hazard activity at `1x`, `5x`, or `10x` speed.
5. **Custom Alert Rules & Reports:** Configure threshold-based rules under **Alert Center** and generate downloadable hazard summaries under **Environmental Reports**.
6. **Live API Verification & ETL Demo Scripts:**
   ```bash
   # Test all 7 live ingestion pipelines independently
   python backend/app/test_apis.py

   # Print before/after Pandas cleaning, schema, and severity sample
   python scripts/show_capstone_module2.py
   ```

---

## 11. Screenshots

### Mission Control Dashboard View
![EarthWatch Mission Control Dashboard](earthwatch_dashboard.png)

### Full-Page Analytics & Data Quality Overview
![EarthWatch Full Page Dashboard](earthwatch_fullpage.png)

---

## 12. Results and Output

### Standalone Live API Health Check Output
```text
===========================================================================
EARTHWATCH GLOBAL HAZARD INGESTION SUITE - LIVE API HEALTH CHECK
===========================================================================
Source / API                            | Status     | Records  | Latency    | Dups
---------------------------------------------------------------------------
1. USGS Earthquakes                     | healthy    | 228      |  1763.2 ms | 0
2. NASA FIRMS Wildfires                 | demo_mode  | 10       |     0.0 ms | 0
3. NASA EONET v3 Natural Events         | healthy    | 46       |  2756.3 ms | 0
4. GDACS Disaster Alerts                | healthy    | 81       |  2570.4 ms | 0
5. Open-Meteo Weather / Derived Monsoon | healthy    | 9        | 14195.8 ms | 0
6. Open-Meteo Global River Floods       | healthy    | 4        |  6104.0 ms | 0
7. Open-Meteo Air Quality & Smoke       | healthy    | 8        |  7480.8 ms | 0
---------------------------------------------------------------------------
TOTAL INGESTED ACTIVE HAZARDS: 386
===========================================================================
```

### Seeded SQLite Database Snapshot (`backend/data/earthwatch.db`)
- **Total stored hazards:** `1,644` normalized records across 9 hazard categories (`earthquake`: 1,106, `wildfire`: 314, `severe_storm`: 68, `air_quality`: 62, `flood`: 38, `monsoon_rain`: 18, `cyclone`: 17, `drought`: 11, `volcano`: 10)
- **Data quality logs:** `318` recorded ETL execution runs
- **Cached API responses:** `63` persistent TTL cache entries
- **Alert rules:** `4` configured rules

### Honest Scope & Methodology
1. **Near Real-Time Monitoring vs. Prediction:** EarthWatch monitors active and emerging hazards using official scientific telemetry; it does not predict earthquakes or cyclones.
2. **Satellite Fire Latency:** NASA FIRMS VIIRS polar-orbiting detections typically lag real-world ignitions by ~2–4 hours.
3. **Derived Monsoon Activity:** Because no single global live monsoon feed exists, monsoon activity is derived from Open-Meteo precipitation intensity over bounded monsoon basins.
4. **Deterministic Severity Scoring:** Scores (0–100) are computed from documented rules in `backend/app/rules/severity_rules.json`.

---

## 13. Future Enhancements

- Add PostgreSQL / PostGIS support for large-scale historical geospatial querying and multi-user deployments.
- Integrate push notification channels (Email, Telegram, Discord, Slack webhooks) for user-defined alert rules.
- Add automated unit and integration tests (`pytest` + `vitest`) inside the GitHub Actions CI pipeline.
- Expand live storm-track cone overlays and animated wind/precipitation particle layers on the 3D globe.
- Introduce role-based authentication and saved workspace dashboards.

---

## 14. Author Information

- **Author:** Sabarish Ramesh
- **GitHub:** [https://github.com/sabarishramesh](https://github.com/sabarishramesh)

---

## License

This project is licensed under the [MIT License](LICENSE).
