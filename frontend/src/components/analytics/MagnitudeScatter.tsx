import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { fetchScatter } from '../../services/api';

export const MagnitudeScatter: React.FC = () => {
  const [data, setData] = useState<any[]>([]);

  useEffect(() => {
    fetchScatter()
      .then(setData)
      .catch(console.error);
  }, []);

  // Format points: [magnitude, depth_km, severity_score, title]
  const scatterData = (data || []).map(d => [d.magnitude, d.depth_km, d.severity_score, d.title]);

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      backgroundColor: 'rgba(10, 16, 31, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.3)',
      textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono', fontSize: 11 },
      formatter: (param: any) => {
        const val = param.data;
        return `<strong>${val[3] || 'Earthquake'}</strong><br/>Magnitude: M ${val[0]}<br/>Focal Depth: ${val[1]} km<br/>Severity: ${val[2]}/100`;
      }
    },
    grid: { left: '4%', right: '4%', bottom: '5%', top: '12%', containLabel: true },
    xAxis: {
      type: 'value',
      name: 'Magnitude',
      nameTextStyle: { color: '#94a3b8', fontSize: 10 },
      splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.3)' } },
      axisLabel: { color: '#64748b', fontSize: 10 }
    },
    yAxis: {
      type: 'value',
      name: 'Depth (km)',
      inverse: true, // Deep events plotted downwards like real earth crust!
      nameTextStyle: { color: '#94a3b8', fontSize: 10 },
      splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.3)' } },
      axisLabel: { color: '#64748b', fontSize: 10 }
    },
    series: [
      {
        name: 'Earthquakes',
        type: 'scatter',
        data: scatterData,
        symbolSize: (dataItem: any) => Math.max(5, (dataItem[0] || 3) * 2.5),
        itemStyle: {
          color: (param: any) => {
            const score = param.data[2] || 0;
            return score >= 80 ? '#ef4444' : score >= 60 ? '#f97316' : score >= 30 ? '#eab308' : '#06b6d4';
          },
          opacity: 0.8
        }
      }
    ]
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
      <div className="text-xs font-mono font-bold text-slate-300 mb-2">
        DEPTH VS MAGNITUDE DISTRIBUTION (SCATTER)
      </div>
      <div className="h-56">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
