import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchSankey } from '../../services/api';

export const HazardSankey: React.FC = () => {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetchSankey()
      .then(setData)
      .catch(console.error);
  }, []);

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      triggerOn: 'mousemove',
      backgroundColor: 'rgba(10, 16, 31, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.3)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 }
    },
    series: [
      {
        type: 'sankey',
        data: data?.nodes || [],
        links: data?.links || [],
        emphasis: { focus: 'adjacency' },
        lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.45 },
        label: {
          color: '#e2e8f0',
          fontFamily: 'JetBrains Mono',
          fontSize: 10
        },
        itemStyle: {
          borderWidth: 1,
          borderColor: '#38bdf8'
        }
      }
    ]
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
      <div className="text-xs font-mono font-bold text-slate-300 mb-2">
        HAZARD TYPE → SEVERITY → REGION FLOW (SANKEY)
      </div>
      <div className="h-56">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
