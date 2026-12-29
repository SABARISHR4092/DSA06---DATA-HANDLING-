import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchHierarchy } from '../../services/api';

export const HierarchyChart: React.FC = () => {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetchHierarchy()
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
    series: [
      {
        type: 'sunburst',
        data: data?.children || [],
        radius: [0, '88%'],
        sort: undefined,
        emphasis: { focus: 'ancestor' },
        levels: [
          {},
          {
            r0: '15%',
            r: '50%',
            itemStyle: { borderWidth: 2 },
            label: { rotate: 'tangential', fontSize: 10, color: '#e2e8f0', fontFamily: 'Rajdhani' }
          },
          {
            r0: '50%',
            r: '88%',
            label: { align: 'right', fontSize: 9, color: '#94a3b8' }
          }
        ]
      }
    ]
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
      <div className="text-xs font-mono font-bold text-slate-300 mb-2">
        GEOGRAPHIC HAZARD HIERARCHY (SUNBURST)
      </div>
      <div className="h-56">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
