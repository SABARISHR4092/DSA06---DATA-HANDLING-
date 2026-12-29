import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';
import { fetchForecastWeather, fetchHourlyWeather } from '../../services/api';
import { CloudRain, Info, MapPin } from 'lucide-react';

export const MonsoonRainfall: React.FC = () => {
  const { events, selectedCity, setSelectedEvent, selectCityAndOpenWeather } = useHazard();
  const [cityHourly, setCityHourly] = useState<any[]>([]);
  const [cityDaily, setCityDaily] = useState<any[]>([]);

  const monsoonEvents = events.filter(
    (e) => e.hazard_type === 'monsoon_rain' || (e.hazard_type === 'severe_storm' && e.unit === 'mm/h')
  );

  useEffect(() => {
    Promise.all([
      fetchHourlyWeather(selectedCity.latitude, selectedCity.longitude, 72),
      fetchForecastWeather(selectedCity.latitude, selectedCity.longitude, 7),
    ])
      .then(([h, d]) => {
        setCityHourly(h.hourly || []);
        setCityDaily(d.daily || []);
      })
      .catch(console.error);
  }, [selectedCity.latitude, selectedCity.longitude]);

  const hourlyRainOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    legend: { data: ['Precipitation (mm)', 'Prob (%)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    grid: { left: '3%', right: '4%', bottom: '5%', top: '18%', containLabel: true },
    xAxis: { type: 'category', data: cityHourly.slice(0, 48).map((h) => h.time?.slice(5, 16).replace('T', ' ')), axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: [
      { type: 'value', name: 'mm', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
      { type: 'value', name: '%', max: 100, splitLine: { show: false }, axisLabel: { color: '#64748b', fontSize: 10 } },
    ],
    series: [
      { name: 'Precipitation (mm)', type: 'bar', data: cityHourly.slice(0, 48).map((h) => h.precipitation_mm ?? 0), itemStyle: { color: '#06b6d4' } },
      { name: 'Prob (%)', type: 'line', yAxisIndex: 1, data: cityHourly.slice(0, 48).map((h) => h.precipitation_probability_pct ?? 0), lineStyle: { color: '#f59e0b', width: 2 } },
    ],
  };

  const dailyRainOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    grid: { left: '3%', right: '4%', bottom: '5%', top: '14%', containLabel: true },
    xAxis: { type: 'category', data: cityDaily.map((d) => d.date), axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: { type: 'value', name: 'mm/day', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: '7-Day Daily Rain', type: 'bar', data: cityDaily.map((d) => d.precipitation_sum_mm ?? 0), itemStyle: { color: '#38bdf8' } },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <CloudRain size={20} className="text-cyan-400" />
            <span>MONSOON & GLOBAL RAINFALL MONITOR</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Active monsoon corridor precipitation intensity + 72h & 7-day rainfall forecast for {selectedCity.name}
          </p>
        </div>
        <button
          onClick={() => selectCityAndOpenWeather(selectedCity)}
          className="px-3 py-1.5 rounded-lg bg-cyan-600/30 border border-cyan-400/40 text-xs font-mono text-cyan-200 flex items-center space-x-1"
        >
          <MapPin size={13} />
          <span>{selectedCity.name} Full Weather</span>
        </button>
      </div>

      <div className="px-4 py-2 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] font-mono text-slate-400 flex items-center space-x-2">
        <Info size={14} className="text-cyan-400 shrink-0" />
        <span>
          <strong>Derived Monsoon Methodology:</strong> Global monsoon alerts are derived from Open-Meteo real-time precipitation rates (&ge;0.1 mm/h) across South Asia, Southeast Asia, West Africa, Amazon, and Northern Australia monsoon troughs.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">
            {selectedCity.name.toUpperCase()} — 48H HOURLY RAINFALL & PROBABILITY (FORECAST)
          </div>
          <div className="h-60">
            <ReactECharts option={hourlyRainOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">
            {selectedCity.name.toUpperCase()} — 7-DAY DAILY RAINFALL ACCUMULATION (mm)
          </div>
          <div className="h-60">
            <ReactECharts option={dailyRainOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
      </div>

      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono">
        <div className="text-cyan-300 font-bold mb-3">
          ACTIVE MONSOON BELT PRECIPITATION DETECTIONS ({monsoonEvents.length})
        </div>
        {monsoonEvents.length === 0 ? (
          <div className="text-slate-400 py-4">No active monsoon corridor rainfall exceeding thresholds in current filter window.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {monsoonEvents.map((ev) => (
              <button
                key={ev.event_id}
                onClick={() => setSelectedEvent(ev)}
                className="text-left p-3 rounded-xl bg-slate-900/70 hover:bg-slate-800/80 border border-slate-800 transition-colors"
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-cyan-400 font-bold">{ev.region}</span>
                  <span className="text-amber-300 font-bold">{ev.magnitude_or_value} {ev.unit}</span>
                </div>
                <div className="text-white font-semibold mt-1 truncate">{ev.title}</div>
                <div className="text-[10px] text-slate-500 mt-1">
                  {ev.lat.toFixed(2)}°, {ev.lon.toFixed(2)}° • Severity {ev.severity_score}/100
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
