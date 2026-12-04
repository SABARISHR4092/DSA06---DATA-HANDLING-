import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchCalendar } from '../../services/api';

export const CalendarHeatmap: React.FC = () => {
  const [data, setData] = useState<any[]>([]);

  useEffect(() => {
    fetchCalendar()
      .then(setData)
      .catch(console.error);
  }, []);

  const currentYear = new Date().getFullYear();

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      position: 'top',
      backgroundColor: 'rgba(10, 16, 31, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.3)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 },
      formatter: (p: any) => `${p.value[0]}: <strong>${p.value[1]}</strong> events recorded`
    },
    visualMap: {
      min: 0,
      max: 60,
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      top: 0,
      textStyle: { color: '#94a3b8', fontSize: 10 },
      inRange: {
        color: ['#0f172a', '#083344', '#06b6d4', '#eab308', '#ef4444']
      }
    },
    calendar: {
      top: 35,
      left: 30,
      right: 30,
      cellSize: ['auto', 13],
      range: currentYear.toString(),
      itemStyle: {
        borderWidth: 1,
        borderColor: '#1e293b'
      },
      splitLine: { lineStyle: { color: '#334155' } },
      yearLabel: { show: false },
      monthLabel: { color: '#64748b', fontSize: 10 },
      dayLabel: { color: '#64748b', fontSize: 9 }
    },
    series: [
      {
        type: 'heatmap',
        coordinateSystem: 'calendar',
        data: data || []
      }
    ]
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
      <div className="text-xs font-mono font-bold text-slate-300 mb-2">
        DAILY HAZARD DENSITY (CALENDAR HEATMAP)
      </div>
      <div className="h-44">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
