import React from 'react';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';

export const TopRegionsChart: React.FC = () => {
  const { events } = useHazard();

  // Aggregate by region
  const regionCounts: Record<string, number> = {};
  events.forEach(e => {
    const reg = e.region || 'Global';
    regionCounts[reg] = (regionCounts[reg] || 0) + 1;
  });

  const sorted = Object.entries(regionCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  const categories = sorted.map(s => s[0]).reverse();
  const values = sorted.map(s => s[1]).reverse();

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(10, 16, 31, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.3)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 }
    },
    grid: { left: '3%', right: '8%', bottom: '3%', top: '8%', containLabel: true },
    xAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.4)' } },
      axisLabel: { color: '#64748b', fontSize: 10 }
    },
    yAxis: {
      type: 'category',
      data: categories,
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: { color: '#94a3b8', fontSize: 10, fontFamily: 'Rajdhani' }
    },
    series: [
      {
        name: 'Events',
        type: 'bar',
        data: values,
        itemStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 1, y2: 0,
            colorStops: [
              { offset: 0, color: 'rgba(6, 182, 212, 0.4)' },
              { offset: 1, color: '#06b6d4' }
            ]
          },
          borderRadius: [0, 4, 4, 0]
        }
      }
    ]
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
      <div className="text-xs font-mono font-bold text-slate-300 mb-2">
        TOP AFFECTED GEOGRAPHIC REGIONS (BAR)
      </div>
      <div className="h-56">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
