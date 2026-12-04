import React from 'react';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';

export const RegionalRiskChoropleth: React.FC = () => {
  const { events } = useHazard();

  // Aggregate average severity by continent
  const regionScores: Record<string, { total: number; count: number }> = {};
  events.forEach(e => {
    const reg = e.region || 'Global';
    if (!regionScores[reg]) regionScores[reg] = { total: 0, count: 0 };
    regionScores[reg].total += e.severity_score;
    regionScores[reg].count += 1;
  });

  const regions = ['Asia', 'Southeast Asia', 'North America', 'South America', 'Europe', 'Africa', 'Oceania'];
  const avgData = regions.map(r => {
    const item = regionScores[r];
    const avg = item && item.count > 0 ? item.total / item.count : 20.0;
    return { name: r, value: Math.round(avg) };
  });

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(10, 16, 31, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.3)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 },
      formatter: '{b}: <strong>{c}/100</strong> Composite Severity'
    },
    grid: { left: '3%', right: '3%', bottom: '3%', top: '8%', containLabel: true },
    xAxis: {
      type: 'category',
      data: avgData.map(d => d.name),
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: { color: '#94a3b8', fontSize: 10, rotate: 20 }
    },
    yAxis: {
      type: 'value',
      max: 100,
      splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.4)' } },
      axisLabel: { color: '#64748b', fontSize: 10 }
    },
    series: [
      {
        name: 'Regional Risk',
        type: 'bar',
        data: avgData.map(d => ({
          value: d.value,
          itemStyle: {
            color: d.value >= 70 ? '#ef4444' : d.value >= 50 ? '#f97316' : d.value >= 30 ? '#eab308' : '#06b6d4'
          }
        })),
        barWidth: '50%',
        label: { show: true, position: 'top', color: '#cbd5e1', fontSize: 10, fontFamily: 'JetBrains Mono' }
      }
    ]
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
      <div className="text-xs font-mono font-bold text-slate-300 mb-2">
        REGIONAL RISK PROFILE (COMPOSITE SCORE)
      </div>
      <div className="h-56">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
