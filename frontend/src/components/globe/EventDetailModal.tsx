import React from 'react';
import { useHazard } from '../../context/HazardContext';
import { formatEventTime } from '../../utils/time';
import { X, ExternalLink, AlertTriangle, MapPin, Clock, Compass, Activity } from 'lucide-react';

export const EventDetailModal: React.FC = () => {
  const { selectedEvent, setSelectedEvent } = useHazard();

  if (!selectedEvent) return null;

  const timeFormatted = formatEventTime(selectedEvent.timestamp_utc);

  const severityColor =
    selectedEvent.severity_level === 'extreme' ? 'border-red-500 text-red-400 bg-red-950/50' :
    selectedEvent.severity_level === 'high' ? 'border-orange-500 text-orange-400 bg-orange-950/50' :
    selectedEvent.severity_level === 'moderate' ? 'border-amber-500 text-amber-400 bg-amber-950/50' :
    'border-cyan-500 text-cyan-400 bg-cyan-950/50';

  let parsedMetadata: Record<string, any> = {};
  try {
    if (selectedEvent.metadata_json) {
      parsedMetadata = JSON.parse(selectedEvent.metadata_json);
    }
  } catch (e) {
    // ignore
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg glass-panel rounded-2xl p-6 border border-cyan-500/30 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-cyan-500/20">
          <div className="flex items-center space-x-3">
            <div className={`px-3 py-1 rounded-full text-xs font-mono font-bold tracking-wider uppercase border ${severityColor}`}>
              {selectedEvent.severity_level} // {selectedEvent.severity_score.toFixed(1)}/100
            </div>
            <span className="text-xs font-mono text-slate-400 uppercase tracking-wider">
              {selectedEvent.source}
            </span>
          </div>
          <button
            onClick={() => setSelectedEvent(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Title */}
        <div className="my-4">
          <h3 className="text-xl font-bold font-display text-white leading-snug">
            {selectedEvent.title}
          </h3>
          <div className="mt-2 flex items-center space-x-4 text-xs font-mono text-slate-400">
            <span className="flex items-center space-x-1">
              <MapPin size={14} className="text-cyan-400" />
              <span>{selectedEvent.lat.toFixed(3)}°, {selectedEvent.lon.toFixed(3)}° ({selectedEvent.region || 'Global'})</span>
            </span>
            <span className="flex items-center space-x-1" title={timeFormatted.utc}>
              <Clock size={14} className="text-cyan-400" />
              <span>{timeFormatted.local} ({timeFormatted.relative})</span>
            </span>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 my-4">
          <div className="p-3 rounded-xl bg-slate-900/60 border border-cyan-500/10">
            <div className="text-xs font-mono text-slate-400 uppercase">Magnitude / Value</div>
            <div className="text-2xl font-bold font-mono text-cyan-300 mt-1">
              {selectedEvent.magnitude_or_value.toLocaleString()} <span className="text-sm font-normal text-slate-400">{selectedEvent.unit}</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/60 border border-cyan-500/10">
            <div className="text-xs font-mono text-slate-400 uppercase">Hazard Category</div>
            <div className="text-lg font-bold font-display text-slate-200 mt-1 capitalize">
              {selectedEvent.hazard_type.replace('_', ' ')}
            </div>
          </div>
        </div>

        {/* Extra Metadata Details */}
        {Object.keys(parsedMetadata).length > 0 && (
          <div className="my-4 p-3 rounded-xl bg-slate-900/40 border border-slate-800 text-xs font-mono">
            <div className="text-slate-400 font-semibold mb-2">TELEMETRY & PARAMETERS:</div>
            <div className="grid grid-cols-2 gap-2 text-slate-300">
              {Object.entries(parsedMetadata).map(([k, v]) => (
                <div key={k} className="truncate">
                  <span className="text-slate-500 uppercase">{k}:</span> {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer Link */}
        <div className="mt-5 pt-3 border-t border-cyan-500/20 flex items-center justify-between">
          <span className="text-xs font-mono text-slate-500">ID: {selectedEvent.event_id}</span>
          {selectedEvent.raw_url && (
            <a
              href={selectedEvent.raw_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center space-x-1 px-4 py-2 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/40 text-xs font-mono text-cyan-200 transition-colors"
            >
              <span>OPEN OFFICIAL BULLETIN</span>
              <ExternalLink size={14} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
