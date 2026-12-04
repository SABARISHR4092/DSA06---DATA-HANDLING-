import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchTimeseries } from '../../services/api';
import { useHazard } from '../../context/HazardContext';

export const TimeSeriesChart: React.FC = () => {
  const { filters } = useHazard();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetchTimeseries(filters.time_window || '7d')
      .then(setData)
      .catch(console.error);
  }, [filters.time_window]);

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(10, 16, 31, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.3)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 }
    },
    legend: {
      data: data?.hazard_types || [],
      textStyle: { color: '#94a3b8', fontSize: 10, fontFamily: 'JetBrains Mono' },
      top: 0
    },
    grid: { left: '3%', right: '4%', bottom: '3%', top: '18%', containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: data?.dates || [],
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: { color: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.4)' } },
      axisLabel: { color: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }
    },
    series: (data?.series || []).map((s: any) => ({
      name: s.name,
      type: 'line',
      smooth: true,
      data: s.data,
      lineStyle: { width: 2 }
    }))
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
      <div className="text-xs font-mono font-bold text-slate-300 mb-2 flex items-center justify-between">
        <span>HAZARD FREQUENCY OVER TIME</span>
        <span className="text-[10px] text-cyan-400 uppercase">{filters.time_window} WINDOW</span>
      </div>
      <div className="h-56">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
