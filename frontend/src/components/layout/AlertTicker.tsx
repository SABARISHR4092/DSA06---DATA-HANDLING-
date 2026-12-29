import React from 'react';
import { useHazard } from '../../context/HazardContext';
import { formatEventTime } from '../../utils/time';
import { AlertCircle, Flame, Waves, Wind, Zap, X } from 'lucide-react';

export const AlertTicker: React.FC = () => {
  const { activeAlert, dismissAlert, setSelectedEvent, events } = useHazard();

  // Pick top 5 highest severity events if no emergency alert is actively flashing
  const topAlerts = events
    .filter(e => e.severity_score >= 70.0 || e.severity_level === 'extreme')
    .slice(0, 8);

  if (activeAlert) {
    return (
      <div className="w-full bg-red-600/90 border-y border-red-400/50 text-white px-4 py-2 flex items-center justify-between text-xs font-mono font-bold animate-pulse shadow-lg z-30">
        <div
          className="flex items-center space-x-3 cursor-pointer overflow-hidden"
          onClick={() => setSelectedEvent(activeAlert)}
        >
          <span className="p-1 rounded bg-black/40 text-red-300">
            <Zap size={16} />
          </span>
          <span className="tracking-widest uppercase text-yellow-300">
            [EMERGENCY BROADCAST // EXTREME THREAT]
          </span>
          <span className="truncate">
            {activeAlert.title} — Severity {activeAlert.severity_score.toFixed(1)}/100 ({activeAlert.region || 'Global'})
          </span>
        </div>
        <button
          onClick={dismissAlert}
          className="p-1 rounded hover:bg-black/30 transition-colors ml-2"
        >
          <X size={16} />
        </button>
      </div>
    );
  }

  if (topAlerts.length === 0) return null;

  return (
    <div className="w-full bg-slate-950/80 border-b border-cyan-500/20 px-4 py-1.5 text-xs font-mono flex items-center overflow-hidden">
      <div className="flex items-center space-x-1.5 text-cyan-400 font-bold shrink-0 mr-4 border-r border-slate-800 pr-4">
        <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
        <span>HIGH SEVERITY TICKER:</span>
      </div>
      <div className="flex items-center space-x-8 overflow-x-auto scrollbar-none whitespace-nowrap">
        {topAlerts.map(alert => (
          <div
            key={alert.event_id}
            onClick={() => setSelectedEvent(alert)}
            className="flex items-center space-x-2 text-slate-300 hover:text-cyan-300 cursor-pointer shrink-0 transition-colors"
          >
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                alert.severity_level === 'extreme' ? 'bg-red-500/20 text-red-400 border border-red-500/40' : 'bg-orange-500/20 text-orange-400 border border-orange-500/40'
              }`}
            >
              {alert.severity_level}
            </span>
            <span>{alert.title}</span>
            <span className="text-cyan-400 font-semibold text-[10px]">({formatEventTime(alert.timestamp_utc).relative})</span>
          </div>
        ))}
      </div>
    </div>
  );
};
