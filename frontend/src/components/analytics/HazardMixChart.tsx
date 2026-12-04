import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchTimeseries } from '../../services/api';

export const HazardMixChart: React.FC = () => {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetchTimeseries('30d')
      .then(setData)
      .catch(console.error);
  }, []);

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross', label: { backgroundColor: '#6a7985' } },
      backgroundColor: 'rgba(10, 16, 31, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.3)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 }
    },
    legend: {
      data: data?.hazard_types || [],
      textStyle: { color: '#94a3b8', fontSize: 10 },
      top: 0
    },
    grid: { left: '3%', right: '4%', bottom: '3%', top: '18%', containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: data?.dates || [],
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: { color: '#64748b', fontSize: 10 }
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.4)' } },
      axisLabel: { color: '#64748b', fontSize: 10 }
    },
    series: (data?.series || []).map((s: any) => ({
      name: s.name,
      type: 'line',
      stack: 'Total',
      areaStyle: { opacity: 0.4 },
      emphasis: { focus: 'series' },
      data: s.data
    }))
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
      <div className="text-xs font-mono font-bold text-slate-300 mb-2">
        HAZARD MIX & COMPOSITION (STACKED AREA)
      </div>
      <div className="h-56">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
