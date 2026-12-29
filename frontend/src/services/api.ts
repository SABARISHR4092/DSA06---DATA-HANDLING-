import { HazardEvent, KPISummary, DataQualityRecord, HazardFilter } from '../types';

const API_BASE = '/api';

async function fetchJson<T = any>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const errBody = await res.json();
      detail = errBody.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail || `Request failed (${res.status})`);
  }
  return res.json();
}

export async function fetchHazards(filter?: Partial<HazardFilter>): Promise<HazardEvent[]> {
  const params = new URLSearchParams();
  if (filter?.hazard_types && filter.hazard_types.length > 0) {
    params.set('hazard_types', filter.hazard_types.join(','));
  }
  if (filter?.min_severity !== undefined && filter.min_severity > 0) {
    params.set('min_severity', filter.min_severity.toString());
  }
  if (filter?.severity_levels && filter.severity_levels.length > 0) {
    params.set('severity_levels', filter.severity_levels.join(','));
  }
  if (filter?.time_window) {
    params.set('time_window', filter.time_window);
  }
  if (filter?.region && filter.region !== 'All') {
    params.set('region', filter.region);
  }
  if (filter?.search) {
    params.set('search', filter.search);
  }
  if (filter?.start_date) {
    params.set('start_date', filter.start_date);
  }
  if (filter?.end_date) {
    params.set('end_date', filter.end_date);
  }
  if (filter?.sources && filter.sources.length > 0) {
    params.set('sources', filter.sources.join(','));
  }
  params.set('limit', '2000');

  return fetchJson(`${API_BASE}/hazards?${params.toString()}`);
}

export async function fetchHazardDetail(eventId: string): Promise<HazardEvent> {
  return fetchJson(`${API_BASE}/hazards/${encodeURIComponent(eventId)}`);
}

export async function fetchKPIs(): Promise<KPISummary> {
  return fetchJson(`${API_BASE}/analytics/kpis`);
}

export async function fetchTimeseries(timeWindow: string = '7d'): Promise<any> {
  return fetchJson(`${API_BASE}/analytics/timeseries?time_window=${encodeURIComponent(timeWindow)}`);
}

export async function fetchScatter(): Promise<any> {
  return fetchJson(`${API_BASE}/analytics/scatter`);
}

export async function fetchRadar(): Promise<any> {
  return fetchJson(`${API_BASE}/analytics/radar`);
}

export async function fetchSankey(): Promise<any> {
  return fetchJson(`${API_BASE}/analytics/sankey`);
}

export async function fetchHierarchy(): Promise<any> {
  return fetchJson(`${API_BASE}/analytics/hierarchy`);
}

export async function fetchCalendar(): Promise<any> {
  return fetchJson(`${API_BASE}/analytics/calendar`);
}

export async function fetchDataQuality(): Promise<DataQualityRecord[]> {
  return fetchJson(`${API_BASE}/data-quality`);
}

// --- Geography & Boundaries ---
export async function searchGeoLocations(query: string, count: number = 12): Promise<any> {
  return fetchJson(`${API_BASE}/geo/search?q=${encodeURIComponent(query)}&count=${count}`);
}

export async function fetchAdminBoundaries(countryCode: string, level: 'ADM1' | 'ADM2' = 'ADM1'): Promise<any> {
  return fetchJson(`${API_BASE}/geo/boundaries/${encodeURIComponent(countryCode)}?level=${level}`);
}

export async function fetchLocationContext(lat: number, lon: number): Promise<any> {
  return fetchJson(`${API_BASE}/geo/location-context?lat=${lat}&lon=${lon}`);
}

// --- Live Weather & Forecast ---
export async function fetchCityWeatherBundle(lat: number, lon: number, forceRefresh: boolean = false): Promise<any> {
  return fetchJson(`${API_BASE}/weather/bundle?latitude=${lat}&longitude=${lon}&force_refresh=${forceRefresh}`);
}

export async function fetchCurrentWeather(lat: number, lon: number, forceRefresh: boolean = false): Promise<any> {
  return fetchJson(`${API_BASE}/weather/current?latitude=${lat}&longitude=${lon}&force_refresh=${forceRefresh}`);
}

export async function fetchHourlyWeather(lat: number, lon: number, hours: number = 72): Promise<any> {
  return fetchJson(`${API_BASE}/weather/hourly?latitude=${lat}&longitude=${lon}&hours=${hours}`);
}

export async function fetchForecastWeather(lat: number, lon: number, days: number = 7): Promise<any> {
  return fetchJson(`${API_BASE}/weather/forecast?latitude=${lat}&longitude=${lon}&days=${days}`);
}

export async function fetchWeatherHistory(lat: number, lon: number, startDate?: string, endDate?: string): Promise<any> {
  const params = new URLSearchParams({ latitude: String(lat), longitude: String(lon) });
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  return fetchJson(`${API_BASE}/weather/history?${params.toString()}`);
}

export async function fetchGlobalWeatherGrid(hourOffset: number = 0): Promise<any> {
  return fetchJson(`${API_BASE}/weather/global-grid?hour_offset=${hourOffset}`);
}

export async function fetchCitiesComparison(
  cities: { name: string; latitude: number; longitude: number }[]
): Promise<any> {
  const coords = cities.map((c) => `${c.name}|${c.latitude}|${c.longitude}`).join(';');
  return fetchJson(`${API_BASE}/weather/compare?coords=${encodeURIComponent(coords)}`);
}

// --- Climate, Flood, Drought, Cyclone & Satellite ---
export async function fetchClimateTrends(lat: number, lon: number, startYear: number = 1985): Promise<any> {
  return fetchJson(`${API_BASE}/climate/trends?latitude=${lat}&longitude=${lon}&start_year=${startYear}`);
}

export async function fetchGlobalClimateSummary(): Promise<any> {
  return fetchJson(`${API_BASE}/climate/global-summary`);
}

export async function fetchFloodMonitor(lat: number, lon: number): Promise<any> {
  return fetchJson(`${API_BASE}/environment/flood?latitude=${lat}&longitude=${lon}`);
}

export async function fetchDroughtMonitor(lat: number, lon: number): Promise<any> {
  return fetchJson(`${API_BASE}/environment/drought?latitude=${lat}&longitude=${lon}`);
}

export async function fetchCyclones(): Promise<any> {
  return fetchJson(`${API_BASE}/environment/cyclones`);
}

export async function fetchSatelliteLayers(): Promise<any> {
  return fetchJson(`${API_BASE}/environment/satellite-layers`);
}

// --- Time Machine, Risk & Correlation ---
export async function fetchHistoricalEvents(
  startDate: string,
  endDate: string,
  hazardTypes?: string,
  minMag: number = 4.5
): Promise<any> {
  const params = new URLSearchParams({
    start_date: startDate,
    end_date: endDate,
    min_magnitude: String(minMag),
  });
  if (hazardTypes) params.set('hazard_types', hazardTypes);
  return fetchJson(`${API_BASE}/history/events?${params.toString()}`);
}

export async function compareWeatherPeriods(
  lat: number,
  lon: number,
  startA: string,
  endA: string,
  startB: string,
  endB: string
): Promise<any> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    start_a: startA,
    end_a: endA,
    start_b: startB,
    end_b: endB,
  });
  return fetchJson(`${API_BASE}/history/compare-periods?${params.toString()}`);
}

export async function fetchRiskMethodology(): Promise<any> {
  return fetchJson(`${API_BASE}/analytics/risk-methodology`);
}

export async function fetchMultiHazardCorrelation(): Promise<any> {
  return fetchJson(`${API_BASE}/analytics/correlation`);
}

// --- Air Quality, Ocean, Space Weather, DHV, Alerts & Reports ---
export async function fetchAirQualityMonitor(lat: number, lon: number): Promise<any> {
  return fetchJson(`${API_BASE}/monitoring/air-quality?latitude=${lat}&longitude=${lon}`);
}

export async function fetchOceanMarineMonitor(lat: number, lon: number): Promise<any> {
  return fetchJson(`${API_BASE}/monitoring/marine?latitude=${lat}&longitude=${lon}`);
}

export async function fetchSpaceWeather(): Promise<any> {
  return fetchJson(`${API_BASE}/monitoring/space-weather`);
}

export async function fetchDhvPipelineStats(region?: string, hazardType?: string, minSeverity?: number): Promise<any> {
  const params = new URLSearchParams();
  if (region && region !== 'All') params.set('region', region);
  if (hazardType && hazardType !== 'all') params.set('hazard_type', hazardType);
  if (minSeverity !== undefined && minSeverity > 0) params.set('min_severity', String(minSeverity));
  return fetchJson(`${API_BASE}/dhv/pipeline-stats?${params.toString()}`);
}

export async function fetchAlertRules(): Promise<any[]> {
  return fetchJson(`${API_BASE}/alerts/rules`);
}

export async function createAlertRule(rule: {
  name: string;
  hazard_type: string;
  metric: string;
  operator: string;
  threshold: number;
  region: string;
}): Promise<any> {
  const res = await fetch(`${API_BASE}/alerts/rules`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rule),
  });
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}

export async function deleteAlertRule(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/alerts/rules/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(res.statusText);
}

export async function fetchEvaluatedAlerts(): Promise<any> {
  return fetchJson(`${API_BASE}/alerts/evaluated`);
}

export async function fetchEnvironmentalReport(reportType: string, region?: string, hazardType?: string): Promise<any> {
  const params = new URLSearchParams({ report_type: reportType, format: 'json' });
  if (region && region !== 'All') params.set('region', region);
  if (hazardType && hazardType !== 'all') params.set('hazard_type', hazardType);
  return fetchJson(`${API_BASE}/reports/generate?${params.toString()}`);
}

export async function fetchCacheStats(): Promise<any> {
  return fetchJson(`${API_BASE}/system/cache-stats`);
}

export async function clearBackendCache(): Promise<any> {
  const res = await fetch(`${API_BASE}/system/cache-clear`, { method: 'POST' });
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}
