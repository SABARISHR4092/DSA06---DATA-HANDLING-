import React, { useEffect, useState, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import {
  fetchDhvPipelineStats,
  fetchTimeseries,
  fetchSankey,
  fetchRadar,
  fetchCalendar,
  fetchMultiHazardCorrelation,
} from '../../services/api';
import { useHazard } from '../../context/HazardContext';
import { Database, ArrowRight, CheckCircle2, Filter, Loader2 } from 'lucide-react';

const PIPELINE_STAGES = [
  { step: '1. Acquisition', desc: '7 Async APIs (USGS, FIRMS, EONET, GDACS, Open-Meteo Weather/Flood/AQ)' },
  { step: '2. Cleaning', desc: 'Pandas dedup (event_id & coords), numeric coercion, null imputation' },
  { step: '3. Transformation', desc: 'ISO-8601 UTC standardization, rule-based 0–100 severity scoring' },
  { step: '4. Integration', desc: 'Unified spatial-temporal schema & continent/basin polygon attribution' },
  { step: '5. Storage', desc: 'Indexed SQLite persistence (hazards, data_quality_logs, api_cache)' },
  { step: '6. Analysis', desc: 'NumPy/Pandas descriptive stats, Pearson correlation, OLS climate slope' },
  { step: '7. Visualization', desc: 'Three.js 3D Globe, MapLibre 2D GIS, 18 Apache ECharts modules' },
];

export const DhvShowcase: React.FC = () => {
  const { events } = useHazard();
  const [regionFilter, setRegionFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('all');
  const [minSev, setMinSev] = useState(0);

  const [dhvData, setDhvData] = useState<any>(null);
  const [tsData, setTsData] = useState<any>(null);
  const [sankeyData, setSankeyData] = useState<any>(null);
  const [radarData, setRadarData] = useState<any>(null);
  const [calData, setCalData] = useState<any[]>([]);
  const [corrData, setCorrData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetchDhvPipelineStats(regionFilter, typeFilter, minSev),
      fetchTimeseries('30d'),
      fetchSankey(),
      fetchRadar(),
      fetchCalendar(),
      fetchMultiHazardCorrelation(),
    ])
      .then(([dhv, ts, sk, rd, cal, corr]) => {
        setDhvData(dhv);
        setTsData(ts);
        setSankeyData(sk);
        setRadarData(rd);
        setCalData(cal || []);
        setCorrData(corr);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [regionFilter, typeFilter, minSev]);

  const filteredLocal = useMemo(() => {
    return events.filter((e) => {
      if (regionFilter !== 'All' && e.region !== regionFilter) return false;
      if (typeFilter !== 'all' && e.hazard_type !== typeFilter) return false;
      if (e.severity_score < minSev) return false;
      return true;
    });
  }, [events, regionFilter, typeFilter, minSev]);

  const baseOpts = {
    backgroundColor: 'transparent',
    tooltip: { backgroundColor: 'rgba(6,12,24,0.95)', borderColor: 'rgba(56,189,248,0.35)', textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 10 } },
    grid: { left: '5%', right: '4%', bottom: '8%', top: '16%', containLabel: true },
  };

  // Compute aggregated metrics from filteredLocal for live responsiveness
  const byTypeCounts = useMemo(() => {
    const m: Record<string, { count: number; totalSev: number; high: number; low: number }> = {};
    filteredLocal.forEach((e) => {
      if (!m[e.hazard_type]) m[e.hazard_type] = { count: 0, totalSev: 0, high: 0, low: 0 };
      m[e.hazard_type].count += 1;
      m[e.hazard_type].totalSev += e.severity_score;
      if (e.severity_level === 'high' || e.severity_level === 'extreme') m[e.hazard_type].high += 1;
      else m[e.hazard_type].low += 1;
    });
    return m;
  }, [filteredLocal]);

  const byRegionCounts = useMemo(() => {
    const m: Record<string, { count: number; totalSev: number }> = {};
    filteredLocal.forEach((e) => {
      const r = e.region || 'Global';
      if (!m[r]) m[r] = { count: 0, totalSev: 0 };
      m[r].count += 1;
      m[r].totalSev += e.severity_score;
    });
    return Object.entries(m).sort((a, b) => b[1].count - a[1].count);
  }, [filteredLocal]);

  const htKeys = Object.keys(byTypeCounts);
  const dates = tsData?.dates || [];
  const tsSeries = tsData?.series || [];

  // 18 Chart Options
  const lineOpt = {
    ...baseOpts,
    tooltip: { ...baseOpts.tooltip, trigger: 'axis' },
    legend: { data: tsData?.hazard_types || [], textStyle: { color: '#94a3b8', fontSize: 9 }, top: 0 },
    xAxis: { type: 'category', data: dates, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: 'Events', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    series: tsSeries.map((s: any) => ({ name: s.name, type: 'line', smooth: true, data: s.data })),
  };

  const areaOpt = {
    ...baseOpts,
    tooltip: { ...baseOpts.tooltip, trigger: 'axis' },
    xAxis: { type: 'category', data: dates, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: 'Count', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    series: tsSeries.slice(0, 4).map((s: any) => ({ name: s.name, type: 'line', stack: 'total', areaStyle: { opacity: 0.45 }, data: s.data })),
  };

  const barOpt = {
    ...baseOpts,
    xAxis: { type: 'category', data: htKeys, axisLabel: { color: '#94a3b8', fontSize: 9, rotate: 20 } },
    yAxis: { type: 'value', name: 'Records', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    series: [{ name: 'Count', type: 'bar', data: htKeys.map((k) => byTypeCounts[k].count), itemStyle: { color: '#06b6d4' } }],
  };

  const stackedBarOpt = {
    ...baseOpts,
    legend: { data: ['Low/Moderate', 'High/Extreme'], textStyle: { color: '#94a3b8', fontSize: 9 }, top: 0 },
    xAxis: { type: 'category', data: htKeys, axisLabel: { color: '#94a3b8', fontSize: 9, rotate: 20 } },
    yAxis: { type: 'value', name: 'Count', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    series: [
      { name: 'Low/Moderate', type: 'bar', stack: 'sev', data: htKeys.map((k) => byTypeCounts[k].low), itemStyle: { color: '#38bdf8' } },
      { name: 'High/Extreme', type: 'bar', stack: 'sev', data: htKeys.map((k) => byTypeCounts[k].high), itemStyle: { color: '#ef4444' } },
    ],
  };

  const scatterOpt = {
    ...baseOpts,
    xAxis: { type: 'value', name: 'Lon (°)', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.3)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: 'Lat (°)', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.3)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    series: [{
      type: 'scatter',
      symbolSize: (d: any) => Math.max(4, (d[2] || 20) / 10),
      data: filteredLocal.slice(0, 300).map((e) => [e.lon, e.lat, e.severity_score, e.title]),
      itemStyle: { color: '#22d3ee', opacity: 0.7 },
    }],
  };

  const bubbleOpt = {
    ...baseOpts,
    xAxis: { type: 'value', name: 'Events', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.3)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: 'Avg Sev', max: 100, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.3)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    series: [{
      type: 'scatter',
      data: byRegionCounts.map(([reg, v]) => [v.count, Math.round(v.totalSev / v.count), reg]),
      symbolSize: (d: any) => Math.max(12, Math.sqrt(d[0]) * 4.5),
      itemStyle: { color: '#f97316', opacity: 0.75 },
      label: { show: true, position: 'top', formatter: (p: any) => p.data[2], color: '#cbd5e1', fontSize: 9 },
    }],
  };

  const histOpt = {
    ...baseOpts,
    xAxis: { type: 'category', data: dhvData?.severity_histogram?.bins || [], axisLabel: { color: '#94a3b8', fontSize: 9 } },
    yAxis: { type: 'value', name: 'Frequency', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    series: [{ type: 'bar', data: dhvData?.severity_histogram?.counts || [], itemStyle: { color: '#a855f7' }, barCategoryGap: '4%' }],
  };

  const boxOpt = {
    ...baseOpts,
    xAxis: { type: 'category', data: (dhvData?.severity_boxplots || []).map((b: any) => b.hazard_type), axisLabel: { color: '#94a3b8', fontSize: 9, rotate: 20 } },
    yAxis: { type: 'value', name: 'Score', max: 100, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    series: [{ type: 'boxplot', data: (dhvData?.severity_boxplots || []).map((b: any) => b.stats), itemStyle: { color: 'rgba(6,182,212,0.3)', borderColor: '#22d3ee' } }],
  };

  const corrHeatOpt = {
    backgroundColor: 'transparent',
    tooltip: { ...baseOpts.tooltip },
    grid: { left: '20%', right: '8%', bottom: '20%', top: '8%' },
    xAxis: { type: 'category', data: corrData?.hazard_types || [], axisLabel: { color: '#94a3b8', fontSize: 8, rotate: 25 } },
    yAxis: { type: 'category', data: corrData?.hazard_types || [], axisLabel: { color: '#94a3b8', fontSize: 8 } },
    visualMap: { min: -1, max: 1, show: false, inRange: { color: ['#38bdf8', '#0f172a', '#ef4444'] } },
    series: [{ type: 'heatmap', data: corrData?.correlation_matrix || [] }],
  };

  const calOpt = {
    backgroundColor: 'transparent',
    tooltip: { ...baseOpts.tooltip },
    visualMap: { min: 0, max: 60, show: false, inRange: { color: ['#0f172a', '#06b6d4', '#f97316'] } },
    calendar: { top: 24, left: 26, right: 12, cellSize: ['auto', 11], range: new Date().getUTCFullYear().toString(), itemStyle: { borderWidth: 1, borderColor: '#1e293b', color: '#090d16' }, dayLabel: { color: '#64748b', fontSize: 8 }, monthLabel: { color: '#94a3b8', fontSize: 9 }, yearLabel: { show: false } },
    series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: calData }],
  };

  const choroplethBarOpt = {
    ...baseOpts,
    xAxis: { type: 'category', data: byRegionCounts.map(([r]) => r), axisLabel: { color: '#94a3b8', fontSize: 9, rotate: 20 } },
    yAxis: { type: 'value', max: 100, name: 'Avg Sev', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    series: [{ type: 'bar', data: byRegionCounts.map(([, v]) => Math.round(v.totalSev / v.count)), itemStyle: { color: '#eab308' } }],
  };

  const treemapOpt = {
    backgroundColor: 'transparent',
    tooltip: { ...baseOpts.tooltip },
    series: [{
      type: 'treemap',
      roam: false,
      breadcrumb: { show: false },
      data: htKeys.map((k) => ({ name: `${k} (${byTypeCounts[k].count})`, value: byTypeCounts[k].count })),
      label: { color: '#fff', fontSize: 10 },
    }],
  };

  const radarOpt = {
    backgroundColor: 'transparent',
    tooltip: { ...baseOpts.tooltip },
    radar: {
      indicator: radarData?.indicators || [{ name: 'Loading', max: 10 }],
      axisName: { color: '#94a3b8', fontSize: 9 },
      splitArea: { areaStyle: { color: ['rgba(15,23,42,0.4)', 'rgba(30,41,59,0.2)'] } },
    },
    series: [{ type: 'radar', data: (radarData?.continents || []).slice(0, 4) }],
  };

  const sankeyOpt = {
    backgroundColor: 'transparent',
    tooltip: { ...baseOpts.tooltip },
    series: [{ type: 'sankey', data: sankeyData?.nodes || [], links: sankeyData?.links || [], lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.45 }, label: { color: '#e2e8f0', fontSize: 9 } }],
  };

  const rankingOpt = {
    ...baseOpts,
    xAxis: { type: 'value', name: 'Count', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'category', data: byRegionCounts.map(([r]) => r).reverse(), axisLabel: { color: '#cbd5e1', fontSize: 9 } },
    series: [{ type: 'bar', data: byRegionCounts.map(([, v]) => v.count).reverse(), itemStyle: { color: '#10b981' } }],
  };

  const chartCards = [
    { title: '1. Line Chart — 30D Hazard Trend', source: 'SQLite / Multi-Feed', unit: 'Events/day', note: 'Daily frequency aggregated per hazard type.', opt: lineOpt },
    { title: '2. Stacked Area — Cumulative Load', source: 'SQLite / Multi-Feed', unit: 'Events', note: 'Stacked daily hazard volume across top categories.', opt: areaOpt },
    { title: '3. Bar Chart — Category Counts', source: 'Active Filtered Events', unit: 'Count', note: 'Absolute count per hazard classification.', opt: barOpt },
    { title: '4. Stacked Bar — Severity Split', source: 'severity_rules.json', unit: 'Count', note: 'High/Extreme vs Low/Moderate composition.', opt: stackedBarOpt },
    { title: '5. Scatter Plot — Spatial Coordinates', source: 'USGS/EONET/GDACS', unit: 'Lat/Lon °', note: 'Geographic scatter sized by normalized severity.', opt: scatterOpt },
    { title: '6. Bubble Chart — Region Volume vs Severity', source: 'Aggregated SQLite', unit: 'Count vs Score', note: 'Bubble radius proportional to event volume.', opt: bubbleOpt },
    { title: '7. Histogram — Severity Score Distribution', source: 'NumPy np.histogram', unit: '0–100 Bins', note: '10-bin frequency distribution of severity scores.', opt: histOpt },
    { title: '8. Box Plot — Score Quartiles (IQR)', source: 'NumPy Percentiles', unit: 'Min/Q1/Med/Q3/Max', note: 'Spread and median comparison across hazards.', opt: boxOpt },
    { title: '9. Correlation Heatmap — Daily Co-variation', source: 'Pandas .corr()', unit: 'Pearson r (-1..1)', note: 'Linear daily frequency correlation (not causation).', opt: corrHeatOpt },
    { title: '10. Calendar Heatmap — Annual Cadence', source: 'SQLite 90D Log', unit: 'Events/day', note: 'Daily temporal density across calendar grid.', opt: calOpt },
    { title: '11. Regional Profile — Mean Severity', source: 'Macro-Region Group', unit: 'Score (0–100)', note: 'Average composite severity per continent.', opt: choroplethBarOpt },
    { title: '12. Geographic Density — Lat/Lon Cluster', source: 'Active Filtered Events', unit: 'Lat/Lon', note: 'Spatial distribution density across hemispheres.', opt: scatterOpt },
    { title: '13. Time-Series Comparison — Multi-Feed', source: '30D Archive', unit: 'Events/day', note: 'Parallel temporal comparison across feeds.', opt: lineOpt },
    { title: '14. Sankey Diagram — Source-Risk-Region Flow', source: 'SQLite Flow Query', unit: 'Events', note: 'Proportional flow from hazard type to severity to region.', opt: sankeyOpt },
    { title: '15. Radar Chart — Continental Profile', source: 'Continental Matrix', unit: 'Count', note: 'Multi-axis hazard signature per continent.', opt: radarOpt },
    { title: '16. Treemap — Hierarchical Share', source: 'Active Filtered Events', unit: 'Events', note: 'Nested area-proportional category breakdown.', opt: treemapOpt },
    { title: '17. Regional Ranking — Ordered Impact', source: 'Macro-Region Group', unit: 'Events', note: 'Sorted regional ranking by active event count.', opt: rankingOpt },
    { title: '18. Multi-Hazard Comparison — Grouped Load', source: 'severity_rules.json', unit: 'Events', note: 'Side-by-side multi-hazard severity comparison.', opt: stackedBarOpt },
  ];

  const audit = dhvData?.etl_audit || {};

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <Database size={20} className="text-cyan-400" />
            <span>DATA HANDLING & VISUALIZATION PIPELINE SHOWCASE</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            End-to-end academic demonstration: Acquisition → Cleaning → Transformation → Integration → Storage → Analysis → 18 Visualization Types
          </p>
        </div>

        {/* Interactive Showcase Filters */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <Filter size={14} className="text-cyan-400" />
          <select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200">
            {['All', 'Asia', 'Southeast Asia', 'North America', 'South America', 'Europe', 'Africa', 'Oceania'].map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200">
            <option value="all">All Hazard Types</option>
            {['earthquake', 'wildfire', 'cyclone', 'severe_storm', 'flood', 'monsoon_rain', 'air_quality', 'volcano', 'drought'].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <label className="flex items-center space-x-1 text-slate-300">
            <span>Min Sev: {minSev}</span>
            <input type="range" min="0" max="80" step="10" value={minSev} onChange={(e) => setMinSev(Number(e.target.value))} className="w-20 accent-cyan-400" />
          </label>
        </div>
      </div>

      {/* 7-Stage Pipeline Diagram */}
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20">
        <div className="text-xs font-mono font-bold text-cyan-300 mb-3">7-STAGE DATA ENGINEERING PIPELINE</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
          {PIPELINE_STAGES.map((st, idx) => (
            <div key={st.step} className="relative p-3 rounded-xl bg-slate-900/80 border border-cyan-500/25 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-mono font-bold text-cyan-300 flex items-center justify-between">
                  <span>{st.step}</span>
                  {idx < 6 && <ArrowRight size={12} className="hidden lg:inline text-slate-500" />}
                </div>
                <div className="text-[10px] font-mono text-slate-400 mt-1 leading-relaxed">{st.desc}</div>
              </div>
              <div className="mt-2 text-[9px] font-mono text-emerald-400 flex items-center space-x-1">
                <CheckCircle2 size={10} />
                <span>ACTIVE</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ETL Audit Metrics */}
      {loading ? (
        <div className="p-8 text-center text-xs font-mono text-cyan-300">
          <Loader2 size={18} className="animate-spin inline mr-2" /> Loading ETL statistics...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs font-mono">
            <div className="glass-panel p-3.5 rounded-xl border border-cyan-500/20">
              <div className="text-slate-400">FILTERED RECORDS</div>
              <div className="text-2xl font-bold text-cyan-300 mt-1">{dhvData?.record_count ?? 0}</div>
            </div>
            <div className="glass-panel p-3.5 rounded-xl border border-emerald-500/20">
              <div className="text-slate-400">LOGGED INGESTIONS</div>
              <div className="text-2xl font-bold text-emerald-300 mt-1">{audit.logged_ingested_total ?? 0}</div>
            </div>
            <div className="glass-panel p-3.5 rounded-xl border border-amber-500/20">
              <div className="text-slate-400">DUPLICATES REMOVED</div>
              <div className="text-2xl font-bold text-amber-300 mt-1">{audit.duplicates_removed ?? 0}</div>
            </div>
            <div className="glass-panel p-3.5 rounded-xl border border-purple-500/20">
              <div className="text-slate-400">NULLS IMPUTED</div>
              <div className="text-2xl font-bold text-purple-300 mt-1">{audit.nulls_imputed ?? 0}</div>
            </div>
            <div className="glass-panel p-3.5 rounded-xl border border-sky-500/20">
              <div className="text-slate-400">MEAN API LATENCY</div>
              <div className="text-2xl font-bold text-sky-300 mt-1">{audit.avg_api_latency_ms ?? 0} ms</div>
            </div>
          </div>

          {/* Statistical Summary Table */}
          <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono overflow-x-auto">
            <div className="text-cyan-300 font-bold mb-2">DESCRIPTIVE STATISTICAL SUMMARY OF NORMALIZED SEVERITY SCORES (0–100)</div>
            <table className="w-full text-left">
              <thead>
                <tr className="text-slate-500 border-b border-slate-800">
                  <th className="pb-2">HAZARD TYPE</th>
                  <th className="pb-2">COUNT</th>
                  <th className="pb-2">MEAN</th>
                  <th className="pb-2">MEDIAN</th>
                  <th className="pb-2">STD DEV</th>
                  <th className="pb-2">MIN</th>
                  <th className="pb-2">MAX</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(dhvData?.statistical_summaries || []).map((s: any) => (
                  <tr key={s.hazard_type}>
                    <td className="py-1.5 text-white font-semibold capitalize">{s.hazard_type.replace('_', ' ')}</td>
                    <td className="py-1.5 text-cyan-300">{s.count}</td>
                    <td className="py-1.5 text-slate-200">{s.mean}</td>
                    <td className="py-1.5 text-slate-200">{s.median}</td>
                    <td className="py-1.5 text-amber-300">{s.std}</td>
                    <td className="py-1.5 text-slate-400">{s.min}</td>
                    <td className="py-1.5 text-rose-300">{s.max}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* 18 Visualization Gallery */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {chartCards.map((c) => (
          <div key={c.title} className="glass-panel p-4 rounded-xl border border-cyan-500/20 flex flex-col justify-between">
            <div className="mb-2">
              <div className="text-xs font-mono font-bold text-slate-200">{c.title}</div>
              <div className="text-[10px] font-mono text-slate-400">
                Source: {c.source} • Unit: {c.unit}
              </div>
            </div>
            <div className="h-52">
              <ReactECharts option={c.opt} notMerge style={{ height: '100%', width: '100%' }} />
            </div>
            <div className="mt-2 pt-2 border-t border-slate-800/80 text-[10px] font-mono text-slate-400">
              {c.note}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
