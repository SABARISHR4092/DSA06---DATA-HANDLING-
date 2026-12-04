export type PageId =
  // Core Exploration
  | 'overview'
  | 'globe-3d'
  | 'world-2d'
  | 'weather-map'
  // Weather
  | 'live-weather'
  | 'city-compare'
  | 'monsoon-rain'
  | 'cyclone-storm'
  // Environment
  | 'climate-explorer'
  | 'climate-change'
  | 'flood-river'
  | 'drought-veg'
  | 'air-quality'
  | 'ocean-marine'
  | 'satellite-intel'
  | 'space-weather'
  // Natural Hazards
  | 'earthquakes'
  | 'wildfires'
  | 'extreme-weather'
  | 'tsunamis'
  | 'geological'
  // Analytics
  | 'global-analytics'
  | 'regional-analytics'
  | 'multi-hazard'
  | 'risk-impact'
  | 'time-machine'
  | 'dhv-showcase'
  // System
  | 'alert-center'
  | 'reports'
  | 'data-health'
  | 'settings';

export interface HazardEvent {
  event_id: string;
  hazard_type:
    | 'earthquake'
    | 'wildfire'
    | 'cyclone'
    | 'flood'
    | 'volcano'
    | 'severe_storm'
    | 'monsoon_rain'
    | 'air_quality'
    | 'tsunami'
    | 'landslide'
    | 'drought';
  title: string;
  lat: number;
  lon: number;
  severity_score: number; // 0.0 - 100.0
  severity_level: 'low' | 'moderate' | 'high' | 'extreme';
  magnitude_or_value: number;
  unit: string;
  timestamp_utc: string;
  source: string;
  raw_url: string;
  region?: string;
  metadata_json?: string;
  created_at?: string;
}

export interface KPISummary {
  total_active_events: number;
  strongest_earthquake?: HazardEvent | null;
  wildfire_detections_24h: number;
  active_alerts_count: number;
  most_affected_region: string;
  global_risk_index: number;
  hazard_counts_by_type: Record<string, number>;
  hazard_counts_by_severity: Record<string, number>;
  timestamp_utc: string;
}

export interface DataQualityRecord {
  source_key: string;
  source: string;
  last_refresh_utc: string;
  status: 'healthy' | 'degraded' | 'demo_mode' | 'error' | 'pending';
  records_ingested: number;
  duplicates_removed: number;
  nulls_handled: number;
  last_latency_ms: number;
  next_refresh_in_seconds: number;
  error_message?: string | null;
}

export interface HazardFilter {
  hazard_types: string[];
  min_severity: number;
  severity_levels: string[];
  time_window: '24h' | '7d' | '30d' | 'all';
  region: string;
  search: string;
  start_date?: string;
  end_date?: string;
  sources?: string[];
}

export interface GlobeLayers {
  earthquakes: boolean;
  wildfires: boolean;
  cyclones: boolean;
  severeStorms: boolean;
  monsoon: boolean;
  floods: boolean;
  volcanoes: boolean;
  landslides: boolean;
  tsunamis: boolean;
  droughts: boolean;
  airQuality: boolean;
  hexDensity: boolean;
  heatLayer: boolean;
  terminator: boolean;
  cloudLayer: boolean;
  dayNightLighting: boolean;
  cityLights: boolean;
  autoRotate: boolean;
  atmosphereGlow: boolean;
}

export interface GeoLocationSelection {
  id?: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
  country_iso3?: string;
  continent?: string;
  admin1?: string;
  admin2?: string;
  timezone?: string;
  elevation?: number;
  population?: number;
}

export interface GeoBreadcrumb {
  continent?: string;
  country?: string;
  countryIso3?: string;
  state?: string;
  district?: string;
  city?: string;
}
