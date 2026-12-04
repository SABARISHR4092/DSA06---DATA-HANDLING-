import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';
import { fetchClimateTrends, fetchGlobalClimateSummary } from '../../services/api';
import { TrendingUp, Info, Loader2, Flame, Snowflake, CloudRain } from 'lucide-react';

export const ClimateExplorer: React.FC<{ mode?: 'explorer' | 'change' }> = ({ mode = 'explorer' }) => {
  const { selectedCity } = useHazard();
  const [startYear, setStartYear] = useState<number>(mode === 'change' ? 1980 : 1991);
  const [data, setData] = useState<any>(null);
  const [globalBenchmarks, setGlobalBenchmarks] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchClimateTrends(selectedCity.latitude, selectedCity.longitude, startYear)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((e) => {
        if (active) setError(e?.message || 'Failed to load climate reanalysis');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCity.latitude, selectedCity.longitude, startYear]);

  useEffect(() => {
    fetchGlobalClimateSummary()
      .then(setGlobalBenchmarks)
      .catch(() => setGlobalBenchmarks(null));
  }, []);

  const annual: any[] = data?.annual || [];
  const monthly: any[] = data?.monthly_comparison || [];
  const years = annual.map((r) => r.year);

  const baseOpts = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(6,12,24,0.95)',
      borderColor: 'rgba(56,189,248,0.35)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 },
    },
    grid: { left: '3%', right: '3%', bottom: '5%', top: '18%', containLabel: true },
  };

  const tempAnomalyOption = {
    ...baseOpts,
    legend: { data: ['Temp Anomaly (°C)', 'Mean Temp (°C)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    xAxis: { type: 'category', data: years, axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: [
      { type: 'value', name: 'Anomaly (°C)', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
      { type: 'value', name: 'Mean (°C)', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { show: false }, axisLabel: { color: '#64748b', fontSize: 10 } },
    ],
    series: [
      {
        name: 'Temp Anomaly (°C)',
        type: 'bar',
        data: annual.map((r) => ({
          value: r.temp_anomaly_c,
          itemStyle: { color: r.temp_anomaly_c >= 0 ? '#ef4444' : '#38bdf8' },
        })),
      },
      {
        name: 'Mean Temp (°C)',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        data: annual.map((r) => r.temp_mean_c),
        lineStyle: { color: '#f59e0b', width: 2 },
      },
    ],
  };

  const precipTrendOption = {
    ...baseOpts,
    legend: { data: ['Annual Rainfall (mm)', 'Anomaly (mm)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    xAxis: { type: 'category', data: years, axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: { type: 'value', name: 'mm/year', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: 'Annual Rainfall (mm)', type: 'bar', data: annual.map((r) => r.precip_total_mm), itemStyle: { color: '#06b6d4' } },
      { name: 'Anomaly (mm)', type: 'line', smooth: true, data: annual.map((r) => r.precip_anomaly_mm), lineStyle: { color: '#a855f7', width: 2 } },
    ],
  };

  const extremesOption = {
    ...baseOpts,
    legend: { data: ['Heatwave Days (>P90)', 'Cold-wave Days (<P10)', 'Dry Days (<1mm)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    xAxis: { type: 'category', data: years, axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: { type: 'value', name: 'Days/yr', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: 'Heatwave Days (>P90)', type: 'line', smooth: true, data: annual.map((r) => r.heatwave_days), lineStyle: { color: '#ef4444', width: 2 } },
      { name: 'Cold-wave Days (<P10)', type: 'line', smooth: true, data: annual.map((r) => r.coldwave_days), lineStyle: { color: '#38bdf8', width: 2 } },
      { name: 'Dry Days (<1mm)', type: 'bar', data: annual.map((r) => r.dry_days), itemStyle: { color: 'rgba(234,179,8,0.35)' } },
    ],
  };

  const monthlyOption = {
    ...baseOpts,
    legend: {
      data: ['1991-2020 Baseline Temp (°C)', `${data?.latest_full_year || 'Latest'} Temp (°C)`, 'Baseline Rain (mm)', 'Latest Rain (mm)'],
      textStyle: { color: '#94a3b8', fontSize: 9 },
      top: 0,
    },
    xAxis: { type: 'category', data: monthly.map((m) => m.month), axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: [
      { type: 'value', name: '°C', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
      { type: 'value', name: 'mm', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { show: false }, axisLabel: { color: '#64748b', fontSize: 10 } },
    ],
    series: [
      { name: '1991-2020 Baseline Temp (°C)', type: 'line', data: monthly.map((m) => m.baseline_temp_c), lineStyle: { color: '#94a3b8', type: 'dashed', width: 2 } },
      { name: `${data?.latest_full_year || 'Latest'} Temp (°C)`, type: 'line', data: monthly.map((m) => m.latest_temp_c), lineStyle: { color: '#f97316', width: 2.5 } },
      { name: 'Baseline Rain (mm)', type: 'bar', yAxisIndex: 1, data: monthly.map((m) => m.baseline_precip_mm), itemStyle: { color: 'rgba(56,189,248,0.35)' } },
      { name: 'Latest Rain (mm)', type: 'bar', yAxisIndex: 1, data: monthly.map((m) => m.latest_precip_mm), itemStyle: { color: '#06b6d4' } },
    ],
  };

  const benchmarkStations: any[] = globalBenchmarks?.stations || [];
  const benchmarkOption = {
    ...baseOpts,
    legend: { data: benchmarkStations.map((s) => s.name), textStyle: { color: '#94a3b8', fontSize: 9 }, top: 0 },
    xAxis: {
      type: 'category',
      data: benchmarkStations[0]?.annual?.map((a: any) => a.year) || [],
      axisLabel: { color: '#64748b', fontSize: 10 },
    },
    yAxis: { type: 'value', name: 'Anomaly (°C)', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: benchmarkStations.map((st) => ({
      name: st.name,
      type: 'line',
      smooth: true,
      showSymbol: false,
      data: (st.annual || []).map((a: any) => a.temp_anomaly_c),
    })),
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <TrendingUp size={20} className="text-cyan-400" />
            <h2 className="text-lg font-display font-bold text-white">
              {mode === 'change' ? 'CLIMATE CHANGE & ANOMALY ANALYSIS' : 'GLOBAL CLIMATE EXPLORER'} — {selectedCity.name.toUpperCase()}
            </h2>
          </div>
          <p className="text-xs font-mono text-slate-400 mt-0.5">
            Multi-decade historical ERA5 climate reanalysis ({selectedCity.latitude.toFixed(2)}°, {selectedCity.longitude.toFixed(2)}°) • Baseline: {data?.baseline_period || '1991-2020'}
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs font-mono">
          <span className="text-slate-400">START YEAR:</span>
          {[1970, 1980, 1991, 2005].map((yr) => (
            <button
              key={yr}
              onClick={() => setStartYear(yr)}
              className={`px-2.5 py-1 rounded border ${
                startYear === yr ? 'bg-cyan-500 text-black font-bold border-cyan-400' : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              {yr}
            </button>
          ))}
        </div>
      </div>

      {/* Explicit Climate vs Weather Distinction */}
      <div className="px-4 py-2 rounded-lg bg-slate-900/70 border border-cyan-500/20 text-[11px] font-mono text-slate-300 flex items-center space-x-2">
        <Info size={14} className="text-cyan-400 shrink-0" />
        <span>
          <strong>Scientific Attribution:</strong> Data represents <strong>Historical Climate Reanalysis (ECMWF ERA5 via Open-Meteo Archive)</strong>, not short-term weather forecasts.
        </span>
      </div>

      {loading ? (
        <div className="glass-panel p-12 rounded-xl flex items-center justify-center space-x-3 text-sm font-mono text-cyan-300">
          <Loader2 size={20} className="animate-spin" />
          <span>Aggregating multi-decade ERA5 daily temperature & precipitation records...</span>
        </div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-red-950/60 border border-red-500/40 text-xs font-mono text-red-200">{error}</div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="glass-panel p-4 rounded-xl border border-orange-500/25">
              <div className="text-[10px] font-mono text-slate-400">WARMING TREND (LINEAR)</div>
              <div className="text-2xl font-mono font-bold text-orange-400 mt-1">
                {data.warming_rate_c_per_decade >= 0 ? '+' : ''}
                {data.warming_rate_c_per_decade}°C / decade
              </div>
              <div className="text-[10px] font-mono text-slate-400">OLS slope across full years</div>
            </div>
            <div className="glass-panel p-4 rounded-xl border border-cyan-500/25">
              <div className="text-[10px] font-mono text-slate-400">BASELINE MEAN TEMP</div>
              <div className="text-2xl font-mono font-bold text-cyan-300 mt-1">{data.baseline_mean_temp_c}°C</div>
              <div className="text-[10px] font-mono text-slate-400">{data.baseline_period} reference</div>
            </div>
            <div className="glass-panel p-4 rounded-xl border border-sky-500/25">
              <div className="text-[10px] font-mono text-slate-400 flex items-center space-x-1">
                <CloudRain size={12} className="text-sky-400" />
                <span>BASELINE ANNUAL RAIN</span>
              </div>
              <div className="text-2xl font-mono font-bold text-sky-300 mt-1">{data.baseline_annual_precip_mm} mm</div>
              <div className="text-[10px] font-mono text-slate-400">Mean annual total</div>
            </div>
            <div className="glass-panel p-4 rounded-xl border border-rose-500/25">
              <div className="text-[10px] font-mono text-slate-400 flex items-center space-x-1">
                <Flame size={12} className="text-rose-400" />
                <span>EXTREME THRESHOLDS (P90/P10)</span>
              </div>
              <div className="text-xl font-mono font-bold text-rose-300 mt-1">
                ≥{data.heatwave_threshold_c}°C / ≤{data.coldwave_threshold_c}°C
              </div>
              <div className="text-[10px] font-mono text-slate-400 flex items-center space-x-1">
                <Snowflake size={10} className="text-sky-400" />
                <span>Local percentile definitions</span>
              </div>
            </div>
          </div>

          {/* Primary Climate Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
              <div className="text-xs font-mono font-bold text-slate-300 mb-2">
                ANNUAL TEMPERATURE ANOMALY VS {data.baseline_period} BASELINE (°C)
              </div>
              <div className="h-64">
                <ReactECharts option={tempAnomalyOption} notMerge style={{ height: '100%', width: '100%' }} />
              </div>
            </div>
            <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
              <div className="text-xs font-mono font-bold text-slate-300 mb-2">
                ANNUAL PRECIPITATION & RAINFALL ANOMALY (mm/year)
              </div>
              <div className="h-64">
                <ReactECharts option={precipTrendOption} notMerge style={{ height: '100%', width: '100%' }} />
              </div>
            </div>
            <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
              <div className="text-xs font-mono font-bold text-slate-300 mb-2">
                SEASONAL COMPARISON: BASELINE VS {data.latest_full_year}
              </div>
              <div className="h-64">
                <ReactECharts option={monthlyOption} notMerge style={{ height: '100%', width: '100%' }} />
              </div>
            </div>
            <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
              <div className="text-xs font-mono font-bold text-slate-300 mb-2">
                HEATWAVE, COLD-WAVE & DRY-DAY TRENDS (DAYS/YEAR)
              </div>
              <div className="h-64">
                <ReactECharts option={extremesOption} notMerge style={{ height: '100%', width: '100%' }} />
              </div>
            </div>
          </div>

          {/* Global Multi-Region Anomaly Comparison */}
          {benchmarkStations.length > 0 && (
            <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
              <div className="text-xs font-mono font-bold text-slate-300 mb-2">
                GLOBAL REGIONAL WARMING ANOMALIES COMPARISON (8 CLIMATE ZONES, 1991–PRESENT)
              </div>
              <div className="h-72">
                <ReactECharts option={benchmarkOption} notMerge style={{ height: '100%', width: '100%' }} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
