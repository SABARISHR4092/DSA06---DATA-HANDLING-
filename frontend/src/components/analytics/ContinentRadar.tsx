import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchRadar } from '../../services/api';

export const ContinentRadar: React.FC = () => {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetchRadar()
      .then(setData)
      .catch(console.error);
  }, []);

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      backgroundColor: 'rgba(10, 16, 31, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.3)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 }
    },
    legend: {
      data: (data?.continents || []).map((c: any) => c.name),
      textStyle: { color: '#94a3b8', fontSize: 9 },
      top: 0
    },
    radar: {
      indicator: data?.indicators || [
        { name: 'Earthquake', max: 50 },
        { name: 'Wildfire', max: 50 },
        { name: 'Severe Storm', max: 50 },
        { name: 'Monsoon Rain', max: 50 },
        { name: 'Flood', max: 50 },
        { name: 'Air Quality', max: 50 }
      ],
      shape: 'polygon',
      splitNumber: 4,
      axisName: { color: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' },
      splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.5)' } },
      splitArea: { show: false },
      axisLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.5)' } }
    },
    series: [
      {
        name: 'Continent Hazard Profile',
        type: 'radar',
        data: data?.continents || []
      }
    ]
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
      <div className="text-xs font-mono font-bold text-slate-300 mb-2">
        CONTINENTAL HAZARD PROFILE (RADAR)
      </div>
      <div className="h-56">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
