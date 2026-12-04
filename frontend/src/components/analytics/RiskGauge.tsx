import React from 'react';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';

export const RiskGauge: React.FC = () => {
  const { kpis } = useHazard();
  const score = kpis?.global_risk_index ?? 25.0;

  const option = {
    backgroundColor: 'transparent',
    series: [
      {
        type: 'gauge',
        startAngle: 180,
        endAngle: 0,
        center: ['50%', '75%'],
        radius: '110%',
        min: 0,
        max: 100,
        splitNumber: 5,
        axisLine: {
          lineStyle: {
            width: 12,
            color: [
              [0.3, '#06b6d4'], // Low Cyan
              [0.6, '#eab308'], // Mod Amber
              [0.8, '#f97316'], // High Orange
              [1, '#ef4444']    // Extreme Red
            ]
          }
        },
        pointer: {
          icon: 'triangle',
          length: '45%',
          width: 8,
          offsetCenter: [0, '-20%'],
          itemStyle: { color: '#f8fafc' }
        },
        axisTick: { length: 6, lineStyle: { color: '#475569', width: 1 } },
        splitLine: { length: 12, lineStyle: { color: '#94a3b8', width: 2 } },
        axisLabel: { color: '#64748b', fontSize: 10, distance: -35 },
        title: {
          offsetCenter: [0, '15%'],
          fontSize: 11,
          fontFamily: 'JetBrains Mono',
          color: '#94a3b8'
        },
        detail: {
          fontSize: 22,
          offsetCenter: [0, '-5%'],
          valueAnimation: true,
          formatter: (value: number) => `${value.toFixed(1)}`,
          color: score >= 80 ? '#ef4444' : score >= 60 ? '#f97316' : score >= 30 ? '#eab308' : '#06b6d4',
          fontFamily: 'JetBrains Mono'
        },
        data: [{ value: score, name: 'COMPOSITE RISK' }]
      }
    ]
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 flex flex-col items-center">
      <div className="w-full text-xs font-mono font-bold text-slate-300 text-left mb-1">
        GLOBAL RISK INDEX GAUGE
      </div>
      <div className="w-full h-44">
        <ReactECharts option={option} style={{ height: '100%', width: '100%' }} />
      </div>
    </div>
  );
};
