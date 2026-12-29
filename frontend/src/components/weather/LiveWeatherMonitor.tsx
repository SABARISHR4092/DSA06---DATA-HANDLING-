import React, { useEffect, useState, useMemo, useCallback } from 'react';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';
import { fetchCityWeatherBundle, searchGeoLocations } from '../../services/api';
import { GeoLocationSelection } from '../../types';
import {
  Search,
  RefreshCw,
  Thermometer,
  Droplets,
  CloudRain,
  Wind,
  Compass,
  Gauge,
  Cloud,
  Sun,
  Eye,
  Sunrise,
  Sunset,
  AlertTriangle,
  Info,
  MapPin,
  Loader2,
  GitCompare,
  Clock,
} from 'lucide-react';

const QUICK_CITIES: GeoLocationSelection[] = [
  { name: 'Chennai', latitude: 13.0827, longitude: 80.2707, country: 'India', admin1: 'Tamil Nadu', admin2: 'Chennai' },
  { name: 'Mumbai', latitude: 19.076, longitude: 72.8777, country: 'India', admin1: 'Maharashtra', admin2: 'Mumbai' },
  { name: 'New Delhi', latitude: 28.6139, longitude: 77.209, country: 'India', admin1: 'Delhi', admin2: 'New Delhi' },
  { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946, country: 'India', admin1: 'Karnataka', admin2: 'Bengaluru Urban' },
  { name: 'London', latitude: 51.5074, longitude: -0.1278, country: 'United Kingdom', admin1: 'England' },
  { name: 'Tokyo', latitude: 35.6762, longitude: 139.6503, country: 'Japan', admin1: 'Tokyo' },
  { name: 'New York', latitude: 40.7128, longitude: -74.006, country: 'United States', admin1: 'New York' },
  { name: 'Sydney', latitude: -33.8688, longitude: 151.2093, country: 'Australia', admin1: 'New South Wales' },
];

function windCompassLabel(deg: number | null | undefined): string {
  if (deg === null || deg === undefined) return '--';
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}

function uvRiskLabel(uv: number | null | undefined): string {
  if (uv === null || uv === undefined) return 'Unknown';
  if (uv < 3) return 'Low';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very High';
  return 'Extreme';
}

export const LiveWeatherMonitor: React.FC = () => {
  const { selectedCity, setSelectedCity, units, setUnits, setActivePage } = useHazard();

  const [bundle, setBundle] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [horizonHours, setHorizonHours] = useState<24 | 48 | 72>(24);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeoLocationSelection[]>([]);
  const [searching, setSearching] = useState(false);

  const loadWeather = useCallback(
    async (force: boolean = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchCityWeatherBundle(selectedCity.latitude, selectedCity.longitude, force);
        setBundle(res);
      } catch (err: any) {
        setError(err?.message || 'Failed to retrieve weather data');
      } finally {
        setLoading(false);
      }
    },
    [selectedCity.latitude, selectedCity.longitude]
  );

  useEffect(() => {
    loadWeather(false);
    // Auto-refresh every 10 minutes aligned with Open-Meteo cache TTL
    const timer = setInterval(() => loadWeather(false), 600000);
    return () => clearInterval(timer);
  }, [loadWeather]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchGeoLocations(q, 10);
        setSearchResults(res.results || []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fmtTemp = (c: number | null | undefined) => {
    if (c === null || c === undefined) return '--';
    return units === 'metric' ? `${c.toFixed(1)}°C` : `${((c * 9) / 5 + 32).toFixed(1)}°F`;
  };
  const valTemp = (c: number | null | undefined) => {
    if (c === null || c === undefined) return null;
    return units === 'metric' ? Number(c.toFixed(1)) : Number(((c * 9) / 5 + 32).toFixed(1));
  };
  const fmtWind = (kmh: number | null | undefined) => {
    if (kmh === null || kmh === undefined) return '--';
    return units === 'metric' ? `${kmh.toFixed(1)} km/h` : `${(kmh * 0.621371).toFixed(1)} mph`;
  };
  const valWind = (kmh: number | null | undefined) => {
    if (kmh === null || kmh === undefined) return null;
    return units === 'metric' ? Number(kmh.toFixed(1)) : Number((kmh * 0.621371).toFixed(1));
  };
  const tempUnit = units === 'metric' ? '°C' : '°F';
  const windUnit = units === 'metric' ? 'km/h' : 'mph';

  const currMeta = bundle?.current;
  const curr = currMeta?.current;
  const hourlyRows: any[] = useMemo(() => (bundle?.hourly?.hourly || []).slice(0, horizonHours), [bundle, horizonHours]);
  const dailyRows: any[] = useMemo(() => bundle?.forecast?.daily || [], [bundle]);

  const localClockStr = useMemo(() => {
    const tz = currMeta?.timezone;
    if (!tz) return '--';
    try {
      return new Intl.DateTimeFormat(undefined, {
        timeZone: tz,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(new Date());
    } catch {
      return currMeta?.observation_time_local || '--';
    }
  }, [currMeta?.timezone, currMeta?.observation_time_local]);

  const chartTheme = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(6, 12, 24, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.35)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 },
    },
    grid: { left: '3%', right: '3%', bottom: '4%', top: '18%', containLabel: true },
  };

  const hourLabels = hourlyRows.map((r) => (r.time ? r.time.slice(5, 16).replace('T', ' ') : ''));

  const tempChartOption = {
    ...chartTheme,
    legend: { data: [`Temp (${tempUnit})`, `Feels Like (${tempUnit})`], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    xAxis: { type: 'category', data: hourLabels, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: tempUnit, nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: `Temp (${tempUnit})`, type: 'line', smooth: true, data: hourlyRows.map((r) => valTemp(r.temperature_c)), lineStyle: { color: '#f97316', width: 2.5 }, areaStyle: { color: 'rgba(249,115,22,0.12)' } },
      { name: `Feels Like (${tempUnit})`, type: 'line', smooth: true, data: hourlyRows.map((r) => valTemp(r.feels_like_c)), lineStyle: { color: '#38bdf8', width: 1.8, type: 'dashed' } },
    ],
  };

  const rainChartOption = {
    ...chartTheme,
    legend: { data: ['Precipitation (mm)', 'Rain (mm)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    xAxis: { type: 'category', data: hourLabels, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: 'mm', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: 'Precipitation (mm)', type: 'bar', data: hourlyRows.map((r) => r.precipitation_mm ?? 0), itemStyle: { color: '#06b6d4' } },
      { name: 'Rain (mm)', type: 'line', smooth: true, data: hourlyRows.map((r) => r.rain_mm ?? 0), lineStyle: { color: '#3b82f6', width: 2 } },
    ],
  };

  const precipProbOption = {
    ...chartTheme,
    xAxis: { type: 'category', data: hourLabels, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', max: 100, name: '%', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: 'Precip Prob (%)', type: 'line', smooth: true, data: hourlyRows.map((r) => r.precipitation_probability_pct ?? 0), lineStyle: { color: '#38bdf8', width: 2 }, areaStyle: { color: 'rgba(56,189,248,0.18)' } },
    ],
  };

  const windChartOption = {
    ...chartTheme,
    legend: { data: [`Wind (${windUnit})`, `Gusts (${windUnit})`], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    xAxis: { type: 'category', data: hourLabels, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: windUnit, nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: `Wind (${windUnit})`, type: 'line', smooth: true, data: hourlyRows.map((r) => valWind(r.wind_speed_kmh)), lineStyle: { color: '#22d3ee', width: 2 } },
      { name: `Gusts (${windUnit})`, type: 'line', smooth: true, data: hourlyRows.map((r) => valWind(r.wind_gusts_kmh)), lineStyle: { color: '#a855f7', width: 1.5, type: 'dotted' } },
    ],
  };

  const humidityChartOption = {
    ...chartTheme,
    xAxis: { type: 'category', data: hourLabels, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', max: 100, name: '%', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: 'Relative Humidity (%)', type: 'line', smooth: true, data: hourlyRows.map((r) => r.humidity_pct ?? 0), lineStyle: { color: '#10b981', width: 2 }, areaStyle: { color: 'rgba(16,185,129,0.16)' } },
    ],
  };

  const pressureChartOption = {
    ...chartTheme,
    xAxis: { type: 'category', data: hourLabels, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', scale: true, name: 'hPa', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: 'MSL Pressure (hPa)', type: 'line', smooth: true, data: hourlyRows.map((r) => r.pressure_msl_hpa), lineStyle: { color: '#eab308', width: 2 } },
    ],
  };

  const dailyTempOption = {
    ...chartTheme,
    legend: { data: [`Max (${tempUnit})`, `Min (${tempUnit})`], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    xAxis: { type: 'category', data: dailyRows.map((d) => d.date), axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: { type: 'value', name: tempUnit, nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: `Max (${tempUnit})`, type: 'line', smooth: true, data: dailyRows.map((d) => valTemp(d.temp_max_c)), lineStyle: { color: '#ef4444', width: 2.5 } },
      { name: `Min (${tempUnit})`, type: 'line', smooth: true, data: dailyRows.map((d) => valTemp(d.temp_min_c)), lineStyle: { color: '#38bdf8', width: 2.5 } },
    ],
  };

  const dailyPrecipOption = {
    ...chartTheme,
    legend: { data: ['Precip Sum (mm)', 'Max Prob (%)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    xAxis: { type: 'category', data: dailyRows.map((d) => d.date), axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: [
      { type: 'value', name: 'mm', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
      { type: 'value', name: '%', max: 100, nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { show: false }, axisLabel: { color: '#64748b', fontSize: 10 } },
    ],
    series: [
      { name: 'Precip Sum (mm)', type: 'bar', data: dailyRows.map((d) => d.precipitation_sum_mm ?? 0), itemStyle: { color: '#06b6d4' } },
      { name: 'Max Prob (%)', type: 'line', yAxisIndex: 1, smooth: true, data: dailyRows.map((d) => d.precip_probability_max_pct ?? 0), lineStyle: { color: '#f59e0b', width: 2 } },
    ],
  };

  return (
    <div className="space-y-5">
      {/* Search & Quick City Bar */}
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[260px] max-w-md">
          <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search any city, town, district, state worldwide..."
            className="w-full pl-9 pr-9 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
          {searching && <Loader2 size={14} className="absolute right-3 top-2.5 text-cyan-400 animate-spin" />}
          {searchResults.length > 0 && (
            <div className="absolute left-0 right-0 mt-1 max-h-72 overflow-y-auto bg-slate-950 border border-cyan-500/40 rounded-xl shadow-2xl z-40 divide-y divide-slate-800">
              {searchResults.map((r, idx) => (
                <button
                  key={`${r.id || r.name}-${idx}`}
                  onClick={() => {
                    setSelectedCity(r);
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-cyan-950/50 text-xs font-mono flex items-center justify-between"
                >
                  <div>
                    <div className="text-white font-semibold">{r.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {[r.admin2, r.admin1, r.country].filter(Boolean).join(' • ')}
                    </div>
                  </div>
                  <span className="text-[10px] text-cyan-400">
                    {r.latitude.toFixed(2)}°, {r.longitude.toFixed(2)}°
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_CITIES.map((c) => (
            <button
              key={c.name}
              onClick={() => setSelectedCity(c)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition-colors ${
                selectedCity.name === c.name
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setUnits(units === 'metric' ? 'imperial' : 'metric')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-cyan-300"
          >
            {units === 'metric' ? '°C / km/h' : '°F / mph'}
          </button>
          <button
            onClick={() => setActivePage('city-compare')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-cyan-500/30 text-xs font-mono text-cyan-200 flex items-center space-x-1"
          >
            <GitCompare size={13} />
            <span>Compare Cities</span>
          </button>
          <button
            onClick={() => loadWeather(true)}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-400/50 text-xs font-mono text-cyan-200 flex items-center space-x-1"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Stale / Error Banners */}
      {currMeta?.is_stale && (
        <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-xs font-mono text-amber-200 flex items-center space-x-2">
          <AlertTriangle size={16} className="text-amber-400 shrink-0" />
          <span>{currMeta.stale_warning || 'Cached meteorological payload exceeds freshness TTL.'}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-xs font-mono text-red-200 flex items-center space-x-2">
          <AlertTriangle size={16} className="text-red-400 shrink-0" />
          <span>Provider Error: {error}</span>
        </div>
      )}

      {/* Top Command Center Hero Banner */}
      <div className="glass-panel rounded-2xl p-5 border border-cyan-500/25 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-6 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-bold">
              {currMeta?.data_type || 'Model-Derived Current Condition'}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
              {currMeta?.cached ? `Cached (${currMeta.age_seconds}s ago)` : 'Fresh API Pull'}
            </span>
          </div>
          <h2 className="text-2xl lg:text-3xl font-display font-bold text-white flex items-center space-x-2">
            <MapPin size={22} className="text-cyan-400 shrink-0" />
            <span>{selectedCity.name}</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            {[selectedCity.admin2, selectedCity.admin1, selectedCity.country].filter(Boolean).join(' • ')} |{' '}
            Coords: {selectedCity.latitude.toFixed(4)}°, {selectedCity.longitude.toFixed(4)}°
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-mono text-slate-300">
            <span className="flex items-center space-x-1">
              <Clock size={13} className="text-cyan-400" />
              <span>Local: {localClockStr} ({currMeta?.timezone || 'auto'})</span>
            </span>
            <span className="text-slate-500">
              Provider: <span className="text-cyan-300">{currMeta?.provider || 'Open-Meteo Forecast API'}</span>
            </span>
          </div>
        </div>

        <div className="lg:col-span-6 flex flex-wrap items-center justify-between lg:justify-end gap-6">
          <div className="text-left lg:text-right">
            <div className="text-4xl lg:text-5xl font-mono font-bold text-cyan-300">
              {loading && !curr ? '...' : fmtTemp(curr?.temperature_c)}
            </div>
            <div className="text-sm font-display font-semibold text-white mt-0.5">
              {curr?.condition || 'Loading conditions...'}
            </div>
            <div className="text-xs font-mono text-slate-400">
              Feels like {fmtTemp(curr?.feels_like_c)} • Updated{' '}
              {currMeta?.retrieved_at_utc ? new Date(currMeta.retrieved_at_utc).toLocaleTimeString() : '--'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] font-mono text-slate-400 space-y-1">
            <div className="flex items-center space-x-2 text-amber-300">
              <Sunrise size={14} />
              <span>Sunrise: {curr?.sunrise ? curr.sunrise.slice(11, 16) : '--'}</span>
            </div>
            <div className="flex items-center space-x-2 text-orange-400">
              <Sunset size={14} />
              <span>Sunset: {curr?.sunset ? curr.sunset.slice(11, 16) : '--'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Honest Data Distinction Note */}
      <div className="px-4 py-2 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] font-mono text-slate-400 flex items-center space-x-2">
        <Info size={14} className="text-cyan-400 shrink-0" />
        <span>
          <strong>Data Provenance:</strong>{' '}
          {currMeta?.provenance_note ||
            'Current conditions are Open-Meteo numerical weather prediction (NWP) grid nowcasts, not direct METAR/airport station observations.'}
        </span>
      </div>

      {/* 10 Individual Weather Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'TEMPERATURE', val: fmtTemp(curr?.temperature_c), sub: `Elevation ${currMeta?.elevation_m ?? '--'} m`, icon: <Thermometer size={15} className="text-orange-400" /> },
          { label: 'FEELS LIKE', val: fmtTemp(curr?.feels_like_c), sub: 'Apparent temperature', icon: <Thermometer size={15} className="text-amber-400" /> },
          { label: 'HUMIDITY', val: curr?.humidity_pct !== undefined ? `${curr.humidity_pct}%` : '--', sub: 'Relative humidity (2m)', icon: <Droplets size={15} className="text-emerald-400" /> },
          { label: 'RAINFALL', val: `${curr?.rain_mm ?? 0} mm`, sub: `Total precip: ${curr?.precipitation_mm ?? 0} mm`, icon: <CloudRain size={15} className="text-cyan-400" /> },
          { label: 'WIND SPEED', val: fmtWind(curr?.wind_speed_kmh), sub: `Gusts: ${fmtWind(curr?.wind_gusts_kmh)}`, icon: <Wind size={15} className="text-sky-400" /> },
          { label: 'WIND DIRECTION', val: curr?.wind_direction_deg !== undefined ? `${curr.wind_direction_deg}° (${windCompassLabel(curr.wind_direction_deg)})` : '--', sub: '10m vector bearing', icon: <Compass size={15} className="text-cyan-300" /> },
          { label: 'PRESSURE (MSL)', val: curr?.pressure_msl_hpa ? `${curr.pressure_msl_hpa.toFixed(1)} hPa` : '--', sub: `Surface: ${curr?.surface_pressure_hpa?.toFixed(0) ?? '--'} hPa`, icon: <Gauge size={15} className="text-yellow-400" /> },
          { label: 'CLOUD COVER', val: curr?.cloud_cover_pct !== undefined ? `${curr.cloud_cover_pct}%` : '--', sub: curr?.is_day ? 'Daytime sky' : 'Nighttime sky', icon: <Cloud size={15} className="text-slate-300" /> },
          { label: 'UV INDEX', val: curr?.uv_index !== null && curr?.uv_index !== undefined ? `${curr.uv_index.toFixed(1)}` : '--', sub: `${uvRiskLabel(curr?.uv_index)} (Max ${curr?.uv_index_max ?? '--'})`, icon: <Sun size={15} className="text-amber-300" /> },
          { label: 'VISIBILITY', val: curr?.visibility_km !== null && curr?.visibility_km !== undefined ? `${curr.visibility_km} km` : '--', sub: `Precip prob: ${curr?.precipitation_probability_pct ?? '--'}%`, icon: <Eye size={15} className="text-indigo-300" /> },
        ].map((card) => (
          <div key={card.label} className="glass-panel p-3.5 rounded-xl border border-cyan-500/20">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>{card.label}</span>
              {card.icon}
            </div>
            <div className="text-xl font-mono font-bold text-white mt-1">{card.val}</div>
            <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Forecast Horizon Selector */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-mono font-bold text-cyan-300">
          HOURLY METEOROLOGICAL FORECAST ({horizonHours}H HORIZON)
        </h3>
        <div className="flex items-center space-x-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs font-mono">
          {([24, 48, 72] as const).map((h) => (
            <button
              key={h}
              onClick={() => setHorizonHours(h)}
              className={`px-3 py-1 rounded ${
                horizonHours === h ? 'bg-cyan-500 text-black font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Next {h}h
            </button>
          ))}
        </div>
      </div>

      {/* 6 Hourly ECharts Visualizations */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">TEMPERATURE & FEELS-LIKE CURVE</div>
          <div className="h-56">
            <ReactECharts option={tempChartOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">HOURLY RAINFALL & PRECIPITATION</div>
          <div className="h-56">
            <ReactECharts option={rainChartOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">PRECIPITATION PROBABILITY (%)</div>
          <div className="h-56">
            <ReactECharts option={precipProbOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">WIND SPEED & GUSTS TIMELINE</div>
          <div className="h-56">
            <ReactECharts option={windChartOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">RELATIVE HUMIDITY TIMELINE</div>
          <div className="h-56">
            <ReactECharts option={humidityChartOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">ATMOSPHERIC PRESSURE (MSL)</div>
          <div className="h-56">
            <ReactECharts option={pressureChartOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
      </div>

      {/* 7-Day Forecast Charts & Daily Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">7-DAY MAX / MIN TEMPERATURE FORECAST</div>
          <div className="h-60">
            <ReactECharts option={dailyTempOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">7-DAY DAILY PRECIPITATION & PROBABILITY</div>
          <div className="h-60">
            <ReactECharts option={dailyPrecipOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
      </div>

      {/* 7-Day Forecast Detailed Table */}
      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono overflow-x-auto">
        <div className="text-cyan-300 font-bold mb-3">7-DAY DAILY METEOROLOGICAL OUTLOOK (FORECAST)</div>
        <table className="w-full text-left">
          <thead>
            <tr className="text-slate-500 border-b border-slate-800">
              <th className="pb-2">DATE</th>
              <th className="pb-2">CONDITION</th>
              <th className="pb-2">MIN / MAX</th>
              <th className="pb-2">PRECIP SUM</th>
              <th className="pb-2">MAX WIND</th>
              <th className="pb-2">UV MAX</th>
              <th className="pb-2">SUNRISE / SUNSET</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {dailyRows.map((d) => (
              <tr key={d.date} className="hover:bg-slate-900/50">
                <td className="py-2 text-cyan-300 font-semibold">{d.date}</td>
                <td className="py-2 text-slate-200">{d.condition}</td>
                <td className="py-2">
                  <span className="text-sky-300">{fmtTemp(d.temp_min_c)}</span> /{' '}
                  <span className="text-orange-300">{fmtTemp(d.temp_max_c)}</span>
                </td>
                <td className="py-2 text-cyan-400">
                  {d.precipitation_sum_mm ?? 0} mm ({d.precip_probability_max_pct ?? 0}%)
                </td>
                <td className="py-2 text-slate-300">{fmtWind(d.wind_speed_max_kmh)}</td>
                <td className="py-2 text-amber-300">{d.uv_index_max ?? '--'}</td>
                <td className="py-2 text-slate-400">
                  {d.sunrise?.slice(11, 16) || '--'} / {d.sunset?.slice(11, 16) || '--'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
