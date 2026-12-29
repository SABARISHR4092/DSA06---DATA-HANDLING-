# EarthWatch V3 — Technical Architecture & API Reference

This document provides the detailed technical architecture, data pipeline mechanics, severity scoring rules, database schema, REST/WebSocket API reference, and deployment instructions for **EarthWatch V3**.

---

## 1. Scheduled Ingestion Pipelines

`backend/app/ingestion/scheduler.py` manages seven asynchronous APScheduler pipelines backed by HTTPX with retry and exponential backoff logic. Each run feeds raw payloads through Pandas normalization (`backend/app/ingestion/normalizer.py`), deterministic severity scoring (`backend/app/services/classifier.py`), SQLite upsert, WebSocket broadcasting, and data-quality logging.

| Pipeline Key | Source Feed | Default Interval | Env Variable | Primary Hazards |
| :--- | :--- | :---: | :--- | :--- |
| `USGS` | USGS GeoJSON Earthquake Feed | `60 s` | `INTERVAL_USGS_SECONDS` | `earthquake` |
| `NASA_FIRMS` | NASA FIRMS VIIRS Active Fires | `1800 s` | `INTERVAL_FIRMS_SECONDS` | `wildfire` |
| `NASA_EONET` | NASA EONET v3 Natural Events | `900 s` | `INTERVAL_EONET_SECONDS` | `volcano`, `severe_storm`, `wildfire`, `flood` |
| `GDACS` | GDACS Live Disaster Alerts | `900 s` | `INTERVAL_GDACS_SECONDS` | `cyclone`, `flood`, `drought`, `tsunami`, `volcano` |
| `OPEN_METEO_WEATHER` | Open-Meteo Forecast API | `1800 s` | `INTERVAL_METEO_WEATHER_SECONDS` | `monsoon_rain`, `severe_storm` |
| `OPEN_METEO_FLOOD` | Open-Meteo Global Flood API | `3600 s` | `INTERVAL_METEO_FLOOD_SECONDS` | `flood` |
| `OPEN_METEO_AQ` | Open-Meteo Air Quality API | `3600 s` | `INTERVAL_METEO_AQ_SECONDS` | `air_quality` |

> **Offline / Rate-Limit Resilience:** When `NASA_FIRMS_MAP_KEY` is empty or an upstream feed is unreachable, the pipeline gracefully serves cached/baseline records and marks the feed status as `demo_mode` in `/api/data-quality` and the UI.

### Additional Live Intelligence APIs (On-Demand Services)
- **Open-Meteo Geocoding & Archive APIs** — City lookup, historical climate trends, and period comparisons.
- **Open-Meteo Marine API** — Wave height, swell, and ocean/marine telemetry.
- **NOAA SWPC** — Space weather metrics (Kp index, solar flux, geomagnetic alerts).
- **NOAA NHC** — Active tropical cyclone advisories.
- **NASA GIBS** — Satellite imagery layer endpoints.
- **geoBoundaries** — Country and administrative boundaries (`ADM0`/`ADM1`/`ADM2`).
- **OpenStreetMap Nominatim** — Reverse geocoding context.

---

## 2. Severity Scoring Engine

All normalized hazards receive a `severity_score` between `0.0` and `100.0` and a corresponding `severity_level`, defined in `backend/app/rules/severity_rules.json` and computed in `backend/app/services/classifier.py`:

| Severity Level | Score Range |
| :--- | :--- |
| `low` | `0.0 – 29.99` |
| `moderate` | `30.0 – 59.99` |
| `high` | `60.0 – 79.99` |
| `extreme` | `80.0 – 100.0` |

| Hazard Type | Primary Metric (Unit) | Base Formula / Mapping | Notes / Bonuses |
| :--- | :--- | :--- | :--- |
| `earthquake` | Magnitude (`mag`) | `clamp((mag - 3.0) / 5.0 * 100, 0, 100)` | `+5.0` if focal depth `< 20 km`; `+15.0` if tsunami flag `== 1` |
| `wildfire` | Fire Radiative Power (`MW`) | `clamp(frp / 250.0 * 100, 15, 100)` | `+10.0` if brightness `> 370 K` |
| `cyclone` | Wind gusts (`km/h`) | `clamp(gust / 220.0 * 100, 20, 100)` | Storm-to-Cat-5 scaling |
| `severe_storm` | Wind gusts (`km/h`) | `clamp(gust / 150.0 * 100, 10, 100)` | Convective wind scaling |
| `monsoon_rain` | Precipitation rate (`mm/h`) | `clamp(rate / 60.0 * 100, 10, 100)` | Derived over monsoon basins |
| `flood` | River discharge (`m³/s`) | `clamp(discharge / 12000.0 * 100, 15, 100)` | Major river basin gauges |
| `air_quality` | US AQI (`AQI`) | `clamp(aqi / 400.0 * 100, 0, 100)` | EPA AQI scaling |
| `volcano` | Alert color (`status`) | `red=95`, `orange=75`, `green=40`, other=`65` | Derived from GDACS/EONET |
| `tsunami` | Alert (`alert`) | `92.0` (`extreme`) | Fixed high-urgency baseline |
| `landslide` | Event (`event`) | `65.0` (`high`) | Fixed baseline |
| `drought` | Alert (`alert`) | `55.0` (`moderate`) | Default baseline score |

---

## 3. SQLite Database Schema

Persistent storage lives in `backend/data/earthwatch.db` (configurable via `DATABASE_PATH`) with six application tables created by `init_db()` in `backend/app/database.py`:

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `hazards` | Unified normalized hazard records (indexed on timestamp, type, severity, level, region, source) | `event_id` (PK), `hazard_type`, `title`, `lat`, `lon`, `severity_score`, `severity_level`, `magnitude_or_value`, `unit`, `timestamp_utc`, `source`, `raw_url`, `region`, `metadata_json`, `created_at` |
| `data_quality_logs` | Per-run ETL audit logs | `id` (PK), `source`, `timestamp_utc`, `status`, `records_ingested`, `duplicates_removed`, `nulls_handled`, `latency_ms`, `error_message` |
| `api_cache` | Persistent TTL cache for external API responses | `cache_key` (PK), `provider`, `payload_json`, `fetched_at_utc`, `expires_at_utc`, `data_type`, `metadata_json` |
| `geo_boundary_cache` | Cached ADM0/ADM1/ADM2 GeoJSON boundaries | `boundary_key` (PK), `iso3`, `admin_level`, `source_name`, `available`, `geojson_text`, `metadata_json`, `fetched_at_utc` |
| `alert_rules` | User-configured threshold alert rules | `id` (PK), `name`, `hazard_type`, `metric`, `operator`, `threshold`, `region`, `enabled`, `created_at` |
| `report_history` | Audit log of generated hazard/environmental reports | `id` (PK), `report_type`, `scope_label`, `format`, `generated_at_utc`, `record_count` |

---

## 4. API Endpoint Reference

Interactive OpenAPI documentation is served automatically at **`http://localhost:8055/docs`** when the backend is running.

### Core Hazards, Analytics & Live Stream (`backend/app/main.py`)
| Method | Path | Description |
| :--- | :--- | :--- |
| `WS` | `/ws/live` | Real-time hazard updates & extreme threat alerts (`ping`/`pong` heartbeat supported) |
| `GET` | `/api/hazards` | Filterable hazards (`hazard_types`, `min_severity`, `severity_levels`, `time_window`, `region`, `sources`, `start_date`, `end_date`, `bbox`, `search`, `limit`) |
| `GET` | `/api/hazards/{event_id}` | Single hazard detail lookup |
| `GET` | `/api/analytics/kpis` | Dashboard KPI summary |
| `GET` | `/api/analytics/timeseries` | Multi-hazard frequency time series (`time_window`) |
| `GET` | `/api/analytics/scatter` | Earthquake depth vs. magnitude scatter data |
| `GET` | `/api/analytics/radar` | Continental multi-hazard radar profile |
| `GET` | `/api/analytics/sankey` | Hazard Type -> Severity -> Region flow data |
| `GET` | `/api/analytics/hierarchy` | Geographic hazard hierarchy sunburst dataset |
| `GET` | `/api/analytics/calendar` | Daily hazard density calendar heatmap data |
| `GET` | `/api/data-quality` | Per-pipeline health, record counts, dups, nulls, latency & refresh countdown |
| `GET` | `/api/health` | Service health check & scheduler state |

### Weather (`/api/weather` — `backend/app/routers/weather.py`)
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/weather/geocode` | City/location geocoding |
| `GET` | `/api/weather/current` | Current weather conditions |
| `GET` | `/api/weather/hourly` | Hourly weather forecast |
| `GET` | `/api/weather/forecast` | Multi-day weather forecast |
| `GET` | `/api/weather/history` | Historical weather series |
| `GET` | `/api/weather/bundle` | Combined current + hourly + forecast payload |
| `GET` | `/api/weather/global-grid` | Global weather grid snapshot |
| `GET` | `/api/weather/compare` | Multi-city weather comparison |

### Geography & Boundaries (`/api/geo` — `backend/app/routers/geo.py`)
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/geo/search` | Location search |
| `GET` | `/api/geo/boundaries/{country_code}` | GeoJSON administrative boundaries |
| `GET` | `/api/geo/location-context` | Reverse-geocoded location context |
| `GET` | `/api/geo/regions-summary` | Aggregated hazard summaries by region |

### Environment & Climate (`backend/app/routers/environment.py`)
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/climate/trends` | Regional climate trend series |
| `GET` | `/api/climate/global-summary` | Global climate anomaly summary |
| `GET` | `/api/environment/flood` | River flood discharge monitoring |
| `GET` | `/api/environment/drought` | Drought monitoring data |
| `GET` | `/api/environment/cyclones` | Active cyclone tracking |
| `GET` | `/api/environment/satellite-layers` | NASA GIBS satellite layer catalog |

### Specialized Monitoring (`/api/monitoring` — `backend/app/routers/monitoring.py`)
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/monitoring/air-quality` | Air quality & PM2.5/PM10 telemetry |
| `GET` | `/api/monitoring/marine` | Ocean & marine conditions |
| `GET` | `/api/monitoring/space-weather` | NOAA SWPC solar & geomagnetic metrics |

### Historical Analytics & Correlation (`backend/app/routers/analytics_v2.py`)
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/history/events` | Historical event time-machine query |
| `GET` | `/api/history/compare-periods` | Period-over-period comparison |
| `GET` | `/api/analytics/risk-methodology` | Exposed scoring methodology metadata |
| `GET` | `/api/analytics/correlation` | Multi-hazard correlation analysis |

### Alerts, Reports & System (`backend/app/routers/system_v2.py`)
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/dhv/pipeline-stats` | Academic ETL & pipeline summary stats |
| `GET` | `/api/alerts/rules` | List configured alert rules |
| `POST` | `/api/alerts/rules` | Create a new alert rule |
| `DELETE` | `/api/alerts/rules/{rule_id}` | Delete an alert rule |
| `GET` | `/api/alerts/evaluated` | Evaluate active rules against live hazards |
| `GET` | `/api/reports/generate` | Generate structured reports |
| `GET` | `/api/system/cache-stats` | Inspect API cache statistics |
| `POST` | `/api/system/cache-clear` | Clear cached external API responses |

---

## 5. Containerization & Deployment

EarthWatch V3 ships with production-ready deployment configs:

- **`Dockerfile`**: Multi-stage build using `node:20-slim` (for React/Vite/Tailwind v4 build) and `python:3.12-slim` (running FastAPI + Uvicorn serving both the API and `frontend/dist` on `${PORT:-8055}`).
- **`render.yaml`**: Ready-to-deploy Render Blueprint (`healthCheckPath: /api/health`).
- **`railway.toml`**: Ready-to-deploy Railway configuration (`healthcheckPath: /api/health`).
- **`.github/workflows/deploy.yml`**: CI/CD workflow that installs & type-checks the frontend, smoke-tests FastAPI, builds and health-tests the Docker container, pushes the image to GHCR, and optionally triggers Render/Railway deploy hooks via repository secrets (`RENDER_DEPLOY_HOOK_URL`, `RAILWAY_TOKEN`).
