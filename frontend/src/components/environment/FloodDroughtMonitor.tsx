import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';
import { fetchFloodMonitor, fetchDroughtMonitor } from '../../services/api';
import { Waves, Sprout, Info, Loader2 } from 'lucide-react';

export const FloodDroughtMonitor: React.FC<{ mode: 'flood' | 'drought' }> = ({ mode }) => {
  const { selectedCity, setSelectedEvent } = useHazard();
  const [floodData, setFloodData] = useState<any>(null);
  const [droughtData, setDroughtData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    if (mode === 'flood') {
      fetchFloodMonitor(selectedCity.latitude, selectedCity.longitude)
        .then(setFloodData)
        .catch((e) => setError(e?.message || 'Flood data unavailable'))
        .finally(() => setLoading(false));
    } else {
      fetchDroughtMonitor(selectedCity.latitude, selectedCity.longitude)
        .then(setDroughtData)
        .catch((e) => setError(e?.message || 'Drought data unavailable'))
        .finally(() => setLoading(false));
    }
  }, [mode, selectedCity.latitude, selectedCity.longitude]);

  if (loading) {
    return (
      <div className="glass-panel p-12 rounded-xl flex items-center justify-center space-x-3 text-sm font-mono text-cyan-300">
        <Loader2 size={20} className="animate-spin" />
        <span>Loading {mode === 'flood' ? 'GloFAS river discharge & basin feeds' : 'ERA5 soil moisture & water-balance models'}...</span>
      </div>
    );
  }

  if (error) {
    return <div className="p-4 rounded-xl bg-red-950/60 border border-red-500/40 text-xs font-mono text-red-200">{error}</div>;
  }

  if (mode === 'flood') {
    const series: any[] = floodData?.series || [];
    const basins: any[] = floodData?.major_basins || [];
    const alerts: any[] = floodData?.active_flood_alerts || [];

    const dischargeOption = {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
      legend: { data: ['Discharge (m³/s)', 'Ensemble Mean', 'Ensemble Max'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
      grid: { left: '3%', right: '3%', bottom: '5%', top: '18%', containLabel: true },
      xAxis: { type: 'category', data: series.map((s) => s.date), axisLabel: { color: '#64748b', fontSize: 9 } },
      yAxis: { type: 'value', name: 'm³/s', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
      series: [
        { name: 'Discharge (m³/s)', type: 'line', smooth: true, data: series.map((s) => s.discharge_m3_s), lineStyle: { color: '#38bdf8', width: 2.5 }, areaStyle: { color: 'rgba(56,189,248,0.16)' } },
        { name: 'Ensemble Mean', type: 'line', smooth: true, data: series.map((s) => s.mean_m3_s), lineStyle: { color: '#10b981', width: 1.5, type: 'dashed' } },
        { name: 'Ensemble Max', type: 'line', smooth: true, data: series.map((s) => s.max_m3_s), lineStyle: { color: '#f97316', width: 1.5, type: 'dotted' } },
      ],
    };

    return (
      <div className="space-y-5">
        <div className="glass-panel rounded-xl p-4 border border-cyan-500/20">
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <Waves size={20} className="text-sky-400" />
            <span>FLOOD & RIVER INTELLIGENCE — {selectedCity.name.toUpperCase()}</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Copernicus GloFAS 5km river discharge (30-day historical model + 14-day ensemble forecast) & global basin thresholds
          </p>
        </div>

        <div className="px-4 py-2 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] font-mono text-slate-400 flex items-center space-x-2">
          <Info size={14} className="text-sky-400 shrink-0" />
          <span><strong>Data Type:</strong> {floodData?.data_type} ({floodData?.provider})</span>
        </div>

        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">
            RIVER DISCHARGE TIMELINE AT {selectedCity.latitude.toFixed(2)}°, {selectedCity.longitude.toFixed(2)}° (m³/s)
          </div>
          <div className="h-64">
            <ReactECharts option={dischargeOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>

        {/* Global Major River Basins Table */}
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono overflow-x-auto">
          <div className="text-sky-300 font-bold mb-3">MAJOR GLOBAL RIVER BASINS & FLOOD THRESHOLD RATIOS</div>
          <table className="w-full text-left">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800">
                <th className="pb-2">BASIN</th>
                <th className="pb-2">COUNTRY</th>
                <th className="pb-2">CURRENT DISCHARGE</th>
                <th className="pb-2">3-DAY MAX FORECAST</th>
                <th className="pb-2">REFERENCE THRESHOLD</th>
                <th className="pb-2">LOAD %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {basins.map((b) => (
                <tr key={b.basin} className="hover:bg-slate-900/50">
                  <td className="py-2 text-white font-semibold">{b.basin}</td>
                  <td className="py-2 text-slate-400">{b.country}</td>
                  <td className="py-2 text-sky-300">{b.current_discharge_m3_s.toLocaleString()} m³/s</td>
                  <td className="py-2 text-cyan-300">{b.forecast_3d_max_m3_s.toLocaleString()} m³/s</td>
                  <td className="py-2 text-slate-400">{b.high_threshold.toLocaleString()} m³/s</td>
                  <td className="py-2">
                    <span className={`px-2 py-0.5 rounded font-bold ${b.threshold_pct >= 80 ? 'bg-red-500/20 text-red-300' : b.threshold_pct >= 50 ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                      {b.threshold_pct}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {alerts.length > 0 && (
          <div className="glass-panel p-4 rounded-xl border border-sky-500/20 text-xs font-mono space-y-2">
            <div className="text-sky-300 font-bold">ACTIVE FLOOD ALERTS ({alerts.length})</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {alerts.slice(0, 8).map((ev) => (
                <button key={ev.event_id} onClick={() => setSelectedEvent(ev)} className="text-left p-2.5 rounded-lg bg-slate-900/70 hover:bg-slate-800 border border-slate-800">
                  <div className="text-white font-semibold truncate">{ev.title}</div>
                  <div className="text-[10px] text-slate-400">{ev.region} • {ev.source} • Score {ev.severity_score}/100</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Drought & Vegetation Monitor
  const sp = droughtData?.soil_profile || {};
  const hist90: any[] = droughtData?.history_90d || [];
  const sum90 = droughtData?.summary_90d || {};

  const waterBalOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    legend: { data: ['Precipitation (mm)', 'ET0 Evapotranspiration (mm)', 'Soil Moisture 0-7cm'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    grid: { left: '3%', right: '3%', bottom: '5%', top: '18%', containLabel: true },
    xAxis: { type: 'category', data: hist90.map((r) => r.date), axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: [
      { type: 'value', name: 'mm/day', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
      { type: 'value', name: 'm³/m³', max: 0.6, splitLine: { show: false }, axisLabel: { color: '#64748b', fontSize: 10 } },
    ],
    series: [
      { name: 'Precipitation (mm)', type: 'bar', data: hist90.map((r) => r.precip_mm), itemStyle: { color: '#06b6d4' } },
      { name: 'ET0 Evapotranspiration (mm)', type: 'line', smooth: true, data: hist90.map((r) => r.et0_mm), lineStyle: { color: '#f97316', width: 2 } },
      { name: 'Soil Moisture 0-7cm', type: 'line', yAxisIndex: 1, smooth: true, data: hist90.map((r) => r.soil_moisture_0_7cm), lineStyle: { color: '#10b981', width: 2 } },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20">
        <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
          <Sprout size={20} className="text-emerald-400" />
          <span>DROUGHT, SOIL MOISTURE & VEGETATION — {selectedCity.name.toUpperCase()}</span>
        </h2>
        <p className="text-xs font-mono text-slate-400">
          Multi-depth volumetric soil moisture, FAO evapotranspiration (ET0), and 90-day climatic water balance
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-panel p-4 rounded-xl border border-amber-500/25">
          <div className="text-[10px] font-mono text-slate-400">DERIVED WATER BALANCE (90D)</div>
          <div className="text-2xl font-mono font-bold text-amber-300 mt-1">{sum90.net_water_balance_mm ?? '--'} mm</div>
          <div className="text-[10px] font-mono text-slate-300">{sum90.derived_status}</div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/25">
          <div className="text-[10px] font-mono text-slate-400">90D RAINFALL VS ET0</div>
          <div className="text-xl font-mono font-bold text-cyan-300 mt-1">
            {sum90.total_precip_mm ?? '--'} / {sum90.total_et0_mm ?? '--'} mm
          </div>
          <div className="text-[10px] font-mono text-slate-400">Precip vs Evapotranspiration</div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-emerald-500/25">
          <div className="text-[10px] font-mono text-slate-400">SURFACE SOIL MOISTURE (0-9cm)</div>
          <div className="text-2xl font-mono font-bold text-emerald-300 mt-1">
            {sp['3_to_9cm_m3_m3'] !== null && sp['3_to_9cm_m3_m3'] !== undefined ? `${sp['3_to_9cm_m3_m3'].toFixed(3)} m³/m³` : '--'}
          </div>
          <div className="text-[10px] font-mono text-slate-400">Surface temp: {sp.soil_temp_0cm_c ?? '--'}°C</div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-sky-500/25">
          <div className="text-[10px] font-mono text-slate-400">ROOT-ZONE MOISTURE (27-81cm)</div>
          <div className="text-2xl font-mono font-bold text-sky-300 mt-1">
            {sp['27_to_81cm_m3_m3'] !== null && sp['27_to_81cm_m3_m3'] !== undefined ? `${sp['27_to_81cm_m3_m3'].toFixed(3)} m³/m³` : '--'}
          </div>
          <div className="text-[10px] font-mono text-slate-400">Deep root zone profile</div>
        </div>
      </div>

      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
        <div className="text-xs font-mono font-bold text-slate-300 mb-2">
          90-DAY PRECIPITATION, EVAPOTRANSPIRATION (ET0) & SOIL MOISTURE REANALYSIS
        </div>
        <div className="h-72">
          <ReactECharts option={waterBalOption} style={{ height: '100%', width: '100%' }} />
        </div>
      </div>
    </div>
  );
};
