import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchMultiHazardCorrelation } from '../../services/api';
import { Network, Info, Loader2 } from 'lucide-react';

export const MultiHazardCorrelation: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMultiHazardCorrelation()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="glass-panel p-12 rounded-xl flex items-center justify-center space-x-2 text-sm font-mono text-cyan-300">
        <Loader2 size={18} className="animate-spin" />
        <span>Running Pearson correlation & spatial-temporal co-occurrence engine...</span>
      </div>
    );
  }

  const labels: string[] = (data?.hazard_types || []).map((h: string) => h.replace('_', ' '));
  const matrix: any[] = data?.correlation_matrix || [];
  const coOcc: any[] = data?.co_occurrences || [];
  const links: any[] = data?.sample_co_occurrence_links || [];
  const qStats = data?.quake_stats || {};

  const heatmapOption = {
    backgroundColor: 'transparent',
    tooltip: {
      position: 'top',
      backgroundColor: 'rgba(6,12,24,0.95)',
      textStyle: { color: '#e2e8f0', fontSize: 11 },
      formatter: (p: any) => `${labels[p.data[0]]} vs ${labels[p.data[1]]}: <strong>r = ${p.data[2]}</strong>`,
    },
    grid: { left: '16%', right: '6%', bottom: '18%', top: '8%' },
    xAxis: { type: 'category', data: labels, axisLabel: { color: '#94a3b8', fontSize: 9, rotate: 30 } },
    yAxis: { type: 'category', data: labels, axisLabel: { color: '#94a3b8', fontSize: 9 } },
    visualMap: {
      min: -1,
      max: 1,
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      textStyle: { color: '#94a3b8', fontSize: 9 },
      inRange: { color: ['#38bdf8', '#0f172a', '#ef4444'] },
    },
    series: [
      {
        type: 'heatmap',
        data: matrix,
        label: { show: true, color: '#e2e8f0', fontSize: 9 },
      },
    ],
  };

  const coOccBarOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    grid: { left: '3%', right: '4%', bottom: '5%', top: '10%', containLabel: true },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: { type: 'category', data: coOcc.slice(0, 10).map((c) => c.pair), axisLabel: { color: '#cbd5e1', fontSize: 10 } },
    series: [
      { name: 'Co-occurring Pairs', type: 'bar', data: coOcc.slice(0, 10).map((c) => c.count), itemStyle: { color: '#a855f7' } },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20">
        <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
          <Network size={20} className="text-purple-400" />
          <span>MULTI-HAZARD CORRELATION ENGINE</span>
        </h2>
        <p className="text-xs font-mono text-slate-400">
          Statistical daily frequency correlation & spatial-temporal proximity (&le;450 km, &le;72h) across {data?.total_records_analyzed || 0} real hazard events
        </p>
      </div>

      <div className="px-4 py-2 rounded-lg bg-amber-950/30 border border-amber-500/30 text-[11px] font-mono text-amber-200 flex items-center space-x-2">
        <Info size={14} className="text-amber-400 shrink-0" />
        <span>
          <strong>Correlation vs Causation:</strong> {data?.disclaimer}
        </span>
      </div>

      {/* Quake-Depth-Tsunami Statistical Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
        <div className="glass-panel p-3.5 rounded-xl border border-orange-500/25">
          <div className="text-slate-400">EARTHQUAKE MAG VS DEPTH (PEARSON r)</div>
          <div className="text-2xl font-bold text-orange-300 mt-1">r = {qStats.mag_depth_pearson_r ?? 0}</div>
          <div className="text-[10px] text-slate-400">Computed across {qStats.count ?? 0} seismic events</div>
        </div>
        <div className="glass-panel p-3.5 rounded-xl border border-pink-500/25">
          <div className="text-slate-400">TSUNAMI-FLAGGED QUAKES</div>
          <div className="text-2xl font-bold text-pink-300 mt-1">{qStats.tsunami_flagged_count ?? 0}</div>
          <div className="text-[10px] text-slate-400">USGS tsunami advisory flag = 1</div>
        </div>
        <div className="glass-panel p-3.5 rounded-xl border border-purple-500/25">
          <div className="text-slate-400">CO-OCCURRENCE CLUSTERS</div>
          <div className="text-2xl font-bold text-purple-300 mt-1">{coOcc.reduce((a, b) => a + b.count, 0)}</div>
          <div className="text-[10px] text-slate-400">Cross-hazard pairs within 450km & 72h</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">
            PEARSON CORRELATION MATRIX (DAILY HAZARD FREQUENCY, {data?.days_analyzed || 0} DAYS)
          </div>
          <div className="h-72">
            <ReactECharts option={heatmapOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">
            SPATIAL-TEMPORAL HAZARD CO-OCCURRENCE PAIRS (&le;450 KM, &le;72H)
          </div>
          <div className="h-72">
            <ReactECharts option={coOccBarOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
      </div>

      {links.length > 0 && (
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono overflow-x-auto">
          <div className="text-purple-300 font-bold mb-3">RECENT PROXIMAL MULTI-HAZARD INTERACTIONS</div>
          <table className="w-full text-left">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800">
                <th className="pb-2">HAZARD A</th>
                <th className="pb-2">EVENT A</th>
                <th className="pb-2">HAZARD B</th>
                <th className="pb-2">EVENT B</th>
                <th className="pb-2">DISTANCE</th>
                <th className="pb-2">REGION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {links.map((l, i) => (
                <tr key={i} className="hover:bg-slate-900/50">
                  <td className="py-2 text-cyan-300 uppercase">{l.hazard_a.replace('_', ' ')}</td>
                  <td className="py-2 text-slate-200 max-w-xs truncate">{l.title_a}</td>
                  <td className="py-2 text-purple-300 uppercase">{l.hazard_b.replace('_', ' ')}</td>
                  <td className="py-2 text-slate-200 max-w-xs truncate">{l.title_b}</td>
                  <td className="py-2 text-amber-300">{l.distance_km} km</td>
                  <td className="py-2 text-slate-400">{l.region}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
