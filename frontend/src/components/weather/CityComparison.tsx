import React, { useEffect, useState, useCallback } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchCitiesComparison, searchGeoLocations } from '../../services/api';
import { GeoLocationSelection } from '../../types';
import { useHazard } from '../../context/HazardContext';
import { Search, Plus, X, GitCompare, Loader2, RefreshCw } from 'lucide-react';

const DEFAULT_COMPARE_CITIES: GeoLocationSelection[] = [
  { name: 'Chennai', latitude: 13.0827, longitude: 80.2707, country: 'India' },
  { name: 'Mumbai', latitude: 19.076, longitude: 72.8777, country: 'India' },
  { name: 'New Delhi', latitude: 28.6139, longitude: 77.209, country: 'India' },
  { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946, country: 'India' },
];

const PALETTE = ['#22d3ee', '#f97316', '#10b981', '#a855f7', '#eab308', '#ec4899'];

export const CityComparison: React.FC = () => {
  const { selectCityAndOpenWeather } = useHazard();
  const [cities, setCities] = useState<GeoLocationSelection[]>(DEFAULT_COMPARE_CITIES);
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoLocationSelection[]>([]);

  const loadComparison = useCallback(async () => {
    if (cities.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCitiesComparison(cities);
      setData(res.cities || []);
    } catch (e: any) {
      setError(e?.message || 'Comparison load failed');
    } finally {
      setLoading(false);
    }
  }, [cities]);

  useEffect(() => {
    loadComparison();
  }, [loadComparison]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await searchGeoLocations(q, 8);
        setResults(res.results || []);
      } catch {
        setResults([]);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [query]);

  const addCity = (c: GeoLocationSelection) => {
    if (cities.length >= 6) return;
    if (!cities.some((x) => x.name === c.name && Math.abs(x.latitude - c.latitude) < 0.05)) {
      setCities((prev) => [...prev, c]);
    }
    setQuery('');
    setResults([]);
  };

  const removeCity = (idx: number) => {
    if (cities.length <= 1) return;
    setCities((prev) => prev.filter((_, i) => i !== idx));
  };

  const hourAxis = data[0]?.hourly?.hourly?.slice(0, 48).map((h: any) => h.time?.slice(5, 16).replace('T', ' ')) || [];
  const dailyAxis = data[0]?.forecast?.daily?.map((d: any) => d.date) || [];

  const baseOpt = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(6,12,24,0.95)',
      borderColor: 'rgba(56,189,248,0.3)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 },
    },
    legend: { data: data.map((c) => c.name), textStyle: { color: '#cbd5e1', fontSize: 10 }, top: 0 },
    grid: { left: '3%', right: '3%', bottom: '4%', top: '18%', containLabel: true },
  };

  const tempCompareOption = {
    ...baseOpt,
    xAxis: { type: 'category', data: hourAxis, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: '°C', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: data.map((c, i) => ({
      name: c.name,
      type: 'line',
      smooth: true,
      data: (c.hourly?.hourly || []).slice(0, 48).map((h: any) => h.temperature_c),
      lineStyle: { color: PALETTE[i % PALETTE.length], width: 2.2 },
    })),
  };

  const humidityCompareOption = {
    ...baseOpt,
    xAxis: { type: 'category', data: hourAxis, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', max: 100, name: '%', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: data.map((c, i) => ({
      name: c.name,
      type: 'line',
      smooth: true,
      data: (c.hourly?.hourly || []).slice(0, 48).map((h: any) => h.humidity_pct),
      lineStyle: { color: PALETTE[i % PALETTE.length], width: 2 },
    })),
  };

  const windCompareOption = {
    ...baseOpt,
    xAxis: { type: 'category', data: hourAxis, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: 'km/h', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: data.map((c, i) => ({
      name: c.name,
      type: 'line',
      smooth: true,
      data: (c.hourly?.hourly || []).slice(0, 48).map((h: any) => h.wind_speed_kmh),
      lineStyle: { color: PALETTE[i % PALETTE.length], width: 2 },
    })),
  };

  const rain7dCompareOption = {
    ...baseOpt,
    xAxis: { type: 'category', data: dailyAxis, axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: { type: 'value', name: 'mm/day', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: data.map((c, i) => ({
      name: c.name,
      type: 'bar',
      data: (c.forecast?.daily || []).map((d: any) => d.precipitation_sum_mm ?? 0),
      itemStyle: { color: PALETTE[i % PALETTE.length] },
    })),
  };

  return (
    <div className="space-y-5">
      {/* Header & City Selector */}
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <GitCompare size={20} className="text-cyan-400" />
            <span>MULTI-CITY WEATHER COMPARISON</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Side-by-side meteorological comparison using Open-Meteo Forecast API (up to 6 global cities)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-2.5 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Add city to compare..."
              className="pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-white w-56 focus:outline-none focus:border-cyan-400"
            />
            {results.length > 0 && (
              <div className="absolute right-0 mt-1 w-72 max-h-64 overflow-y-auto bg-slate-950 border border-cyan-500/40 rounded-xl shadow-2xl z-40 divide-y divide-slate-800">
                {results.map((r, idx) => (
                  <button
                    key={`${r.name}-${idx}`}
                    onClick={() => addCity(r)}
                    className="w-full text-left px-3 py-2 hover:bg-cyan-950/50 text-xs font-mono flex items-center justify-between"
                  >
                    <div>
                      <div className="text-white font-semibold">{r.name}</div>
                      <div className="text-[10px] text-slate-400">{[r.admin1, r.country].filter(Boolean).join(', ')}</div>
                    </div>
                    <Plus size={13} className="text-cyan-400" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={loadComparison}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-400/50 text-xs font-mono text-cyan-200 flex items-center space-x-1"
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Selected City Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {cities.map((c, idx) => (
          <div
            key={`${c.name}-${idx}`}
            className="px-3 py-1.5 rounded-lg bg-slate-900/90 border text-xs font-mono flex items-center space-x-2"
            style={{ borderColor: PALETTE[idx % PALETTE.length] }}
          >
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PALETTE[idx % PALETTE.length] }} />
            <button onClick={() => selectCityAndOpenWeather(c)} className="text-white font-semibold hover:text-cyan-300">
              {c.name}
            </button>
            {cities.length > 1 && (
              <button onClick={() => removeCity(idx)} className="text-slate-500 hover:text-rose-400">
                <X size={13} />
              </button>
            )}
          </div>
        ))}
      </div>

      {error && <div className="p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-xs font-mono text-red-200">{error}</div>}

      {/* Current Conditions Comparison Table */}
      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 overflow-x-auto text-xs font-mono">
        <table className="w-full text-left">
          <thead>
            <tr className="text-slate-500 border-b border-slate-800">
              <th className="pb-2">CITY</th>
              <th className="pb-2">CONDITION</th>
              <th className="pb-2">TEMP</th>
              <th className="pb-2">FEELS LIKE</th>
              <th className="pb-2">HUMIDITY</th>
              <th className="pb-2">RAIN NOW</th>
              <th className="pb-2">WIND (GUSTS)</th>
              <th className="pb-2">PRESSURE</th>
              <th className="pb-2">7D PRECIP TOTAL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {data.map((c, idx) => {
              const cur = c.current?.current || {};
              const total7dRain = (c.forecast?.daily || []).reduce((acc: number, d: any) => acc + (d.precipitation_sum_mm || 0), 0);
              return (
                <tr key={c.name} className="hover:bg-slate-900/50">
                  <td className="py-2.5 font-bold" style={{ color: PALETTE[idx % PALETTE.length] }}>
                    {c.name}
                  </td>
                  <td className="py-2.5 text-slate-200">{cur.condition || '--'}</td>
                  <td className="py-2.5 text-white font-bold">{cur.temperature_c ?? '--'} °C</td>
                  <td className="py-2.5 text-slate-300">{cur.feels_like_c ?? '--'} °C</td>
                  <td className="py-2.5 text-emerald-300">{cur.humidity_pct ?? '--'}%</td>
                  <td className="py-2.5 text-cyan-300">{cur.precipitation_mm ?? 0} mm</td>
                  <td className="py-2.5 text-sky-300">
                    {cur.wind_speed_kmh ?? '--'} ({cur.wind_gusts_kmh ?? '--'}) km/h
                  </td>
                  <td className="py-2.5 text-amber-300">{cur.pressure_msl_hpa?.toFixed(0) ?? '--'} hPa</td>
                  <td className="py-2.5 text-cyan-400 font-bold">{total7dRain.toFixed(1)} mm</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 4 Comparative Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">48-HOUR TEMPERATURE COMPARISON (°C)</div>
          <div className="h-64">
            <ReactECharts option={tempCompareOption} notMerge style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">7-DAY DAILY PRECIPITATION COMPARISON (mm)</div>
          <div className="h-64">
            <ReactECharts option={rain7dCompareOption} notMerge style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">48-HOUR HUMIDITY COMPARISON (%)</div>
          <div className="h-64">
            <ReactECharts option={humidityCompareOption} notMerge style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">48-HOUR WIND SPEED COMPARISON (km/h)</div>
          <div className="h-64">
            <ReactECharts option={windCompareOption} notMerge style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
      </div>
    </div>
  );
};
