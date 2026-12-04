import React from 'react';
import { useHazard } from '../../context/HazardContext';
import { Shield, Flame, Activity, AlertTriangle, MapPin, Gauge } from 'lucide-react';

export const KpiCards: React.FC = () => {
  const { kpis, events } = useHazard();

  const totalActive = kpis?.total_active_events ?? events.length;
  const strongestEq = kpis?.strongest_earthquake;
  const fires24h = kpis?.wildfire_detections_24h ?? events.filter(e => e.hazard_type === 'wildfire').length;
  const activeAlerts = kpis?.active_alerts_count ?? events.filter(e => e.severity_level === 'extreme' || e.severity_level === 'high').length;
  const topRegion = kpis?.most_affected_region ?? 'North America';
  const riskIndex = kpis?.global_risk_index ?? 25.0;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {/* 1. Total Active Hazards */}
      <div className="glass-panel p-3.5 rounded-xl border border-cyan-500/20">
        <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
          <span>ACTIVE HAZARDS</span>
          <Activity size={16} className="text-cyan-400" />
        </div>
        <div className="text-2xl font-bold font-mono text-cyan-300 mt-1">
          {totalActive.toLocaleString()}
        </div>
        <div className="text-[10px] font-mono text-cyan-500/80 mt-0.5">
          Live open feeds
        </div>
      </div>

      {/* 2. Strongest Earthquake */}
      <div className="glass-panel p-3.5 rounded-xl border border-orange-500/20">
        <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
          <span>MAX QUAKE</span>
          <Activity size={16} className="text-orange-400" />
        </div>
        <div className="text-2xl font-bold font-mono text-orange-400 mt-1">
          {strongestEq ? `M ${(strongestEq.magnitude_or_value || 0).toFixed(1)}` : 'M 4.2'}
        </div>
        <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5" title={strongestEq?.title}>
          {strongestEq?.region || 'Global Basin'}
        </div>
      </div>

      {/* 3. Wildfires 24h */}
      <div className="glass-panel p-3.5 rounded-xl border border-red-500/20">
        <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
          <span>24H WILDFIRES</span>
          <Flame size={16} className="text-red-400" />
        </div>
        <div className="text-2xl font-bold font-mono text-red-400 mt-1">
          {fires24h}
        </div>
        <div className="text-[10px] font-mono text-red-400/80 mt-0.5">
          VIIRS Hotspots
        </div>
      </div>

      {/* 4. Active High/Extreme Alerts */}
      <div className="glass-panel p-3.5 rounded-xl border border-rose-500/20">
        <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
          <span>THREAT ALERTS</span>
          <AlertTriangle size={16} className="text-rose-400 animate-pulse" />
        </div>
        <div className="text-2xl font-bold font-mono text-rose-400 mt-1">
          {activeAlerts}
        </div>
        <div className="text-[10px] font-mono text-rose-400/80 mt-0.5">
          High & Extreme
        </div>
      </div>

      {/* 5. Most Affected Region */}
      <div className="glass-panel p-3.5 rounded-xl border border-cyan-500/20">
        <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
          <span>TOP REGION</span>
          <MapPin size={16} className="text-cyan-400" />
        </div>
        <div className="text-lg font-bold font-display text-slate-200 mt-1 truncate" title={topRegion}>
          {topRegion}
        </div>
        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
          Highest cluster density
        </div>
      </div>

      {/* 6. Global Risk Index */}
      <div className="glass-panel p-3.5 rounded-xl border border-amber-500/20">
        <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
          <span>RISK INDEX</span>
          <Gauge size={16} className="text-amber-400" />
        </div>
        <div className="text-2xl font-bold font-mono text-amber-300 mt-1">
          {riskIndex.toFixed(1)} <span className="text-xs text-slate-400 font-normal">/100</span>
        </div>
        <div className="text-[10px] font-mono text-amber-400/80 mt-0.5">
          Composite score
        </div>
      </div>
    </div>
  );
};
