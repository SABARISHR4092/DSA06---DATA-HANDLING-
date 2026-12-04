import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchRiskMethodology } from '../../services/api';
import { ShieldAlert, Info, Loader2 } from 'lucide-react';

export const RiskImpact: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRiskMethodology()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="glass-panel p-12 rounded-xl flex items-center justify-center space-x-2 text-sm font-mono text-cyan-300">
        <Loader2 size={18} className="animate-spin" />
        <span>Computing regional hazard density & population exposure metrics...</span>
      </div>
    );
  }

  const regions: any[] = data?.regions || [];
  const meth = data?.methodology || {};
  const dist = meth.distinctions || {};

  const exposureBubbleOption = {
    backgroundColor: 'transparent',
    tooltip: {
      backgroundColor: 'rgba(6,12,24,0.95)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 },
      formatter: (p: any) => {
        const d = p.data;
        return `<strong>${d[3]}</strong><br/>Hazard Density: ${d[0]} / M km²<br/>Avg Severity: ${d[1]}/100<br/>Population: ${d[2]}M<br/>Composite Indicator: ${d[4]}/100`;
      },
    },
    grid: { left: '5%', right: '6%', bottom: '8%', top: '12%', containLabel: true },
    xAxis: { type: 'value', name: 'Density (events / M km²)', nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    yAxis: { type: 'value', name: 'Avg Severity (0-100)', max: 100, nameTextStyle: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      {
        type: 'scatter',
        data: regions.map((r) => [r.hazard_density_per_million_km2, r.avg_severity_score, r.population_millions, r.region, r.composite_exposure_indicator]),
        symbolSize: (val: any) => Math.max(18, Math.sqrt(val[2] || 50) * 1.15),
        itemStyle: { color: '#22d3ee', opacity: 0.78, borderColor: '#38bdf8', borderWidth: 1.5 },
        label: { show: true, position: 'top', formatter: (p: any) => p.data[3], color: '#e2e8f0', fontSize: 10 },
      },
    ],
  };

  const rankingBarOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    legend: { data: ['Composite Exposure Indicator', 'Avg Severity Score', 'Coastal Pop Share (%)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    grid: { left: '3%', right: '3%', bottom: '5%', top: '18%', containLabel: true },
    xAxis: { type: 'category', data: regions.map((r) => r.region), axisLabel: { color: '#94a3b8', fontSize: 10 } },
    yAxis: { type: 'value', max: 100, splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: 'Composite Exposure Indicator', type: 'bar', data: regions.map((r) => r.composite_exposure_indicator), itemStyle: { color: '#f97316' } },
      { name: 'Avg Severity Score', type: 'bar', data: regions.map((r) => r.avg_severity_score), itemStyle: { color: '#06b6d4' } },
      { name: 'Coastal Pop Share (%)', type: 'line', data: regions.map((r) => r.coastal_population_pct), lineStyle: { color: '#a855f7', width: 2 } },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20">
        <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
          <ShieldAlert size={20} className="text-amber-400" />
          <span>GLOBAL RISK, DENSITY & EXPOSURE ANALYSIS</span>
        </h2>
        <p className="text-xs font-mono text-slate-400">
          Transparent regional hazard density, severity distribution, and coastal/population exposure analysis ({data?.total_events || 0} ingested records)
        </p>
      </div>

      {/* Explicit Methodology & Scientific Distinctions */}
      <div className="glass-panel rounded-xl p-4 border border-amber-500/30 space-y-2 text-xs font-mono">
        <div className="flex items-center space-x-2 text-amber-300 font-bold">
          <Info size={15} />
          <span>DOCUMENTED METHODOLOGY & SCIENTIFIC DISTINCTIONS</span>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 text-cyan-300">
          {meth.formula}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 pt-1 text-[11px] text-slate-300">
          <div><strong className="text-white block">1. Hazard Occurrence:</strong>{dist.hazard_occurrence}</div>
          <div><strong className="text-white block">2. Empirical Density:</strong>{dist.hazard_probability}</div>
          <div><strong className="text-white block">3. Exposure:</strong>{dist.exposure}</div>
          <div><strong className="text-white block">4. Vulnerability:</strong>{dist.vulnerability}</div>
          <div><strong className="text-amber-300 block">5. Scope Disclaimer:</strong>{dist.estimated_risk_note}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">
            HAZARD DENSITY VS SEVERITY & POPULATION EXPOSURE (BUBBLE = POP)
          </div>
          <div className="h-64">
            <ReactECharts option={exposureBubbleOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">
            REGIONAL COMPOSITE EXPOSURE INDICATOR RANKING
          </div>
          <div className="h-64">
            <ReactECharts option={rankingBarOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
      </div>

      {/* Regional Ranking Table */}
      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono overflow-x-auto">
        <div className="text-cyan-300 font-bold mb-3">GEOGRAPHIC EXPOSURE & SEVERITY BREAKDOWN</div>
        <table className="w-full text-left">
          <thead>
            <tr className="text-slate-500 border-b border-slate-800">
              <th className="pb-2">REGION</th>
              <th className="pb-2">OCCURRENCE</th>
              <th className="pb-2">HIGH/EXTREME</th>
              <th className="pb-2">DENSITY (/M km²)</th>
              <th className="pb-2">AVG SEVERITY</th>
              <th className="pb-2">POP (MILLIONS)</th>
              <th className="pb-2">COASTAL POP %</th>
              <th className="pb-2">COMPOSITE INDICATOR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {regions.map((r) => (
              <tr key={r.region} className="hover:bg-slate-900/50">
                <td className="py-2 text-white font-bold">{r.region}</td>
                <td className="py-2 text-cyan-300">{r.hazard_occurrence}</td>
                <td className="py-2 text-rose-300">{r.high_extreme_count}</td>
                <td className="py-2 text-slate-300">{r.hazard_density_per_million_km2}</td>
                <td className="py-2 text-amber-300">{r.avg_severity_score}/100</td>
                <td className="py-2 text-slate-300">{r.population_millions.toLocaleString()}M</td>
                <td className="py-2 text-sky-300">{r.coastal_population_pct}%</td>
                <td className="py-2 font-bold text-orange-300">{r.composite_exposure_indicator}/100</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
