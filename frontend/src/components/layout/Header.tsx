import React, { useState, useEffect } from 'react';
import { useHazard } from '../../context/HazardContext';
import { formatRealTime } from '../../utils/time';
import { Volume2, VolumeX, Database, RefreshCw, Globe2, Clock, MapPin } from 'lucide-react';

export const Header: React.FC = () => {
  const {
    isAudioMuted,
    toggleAudioMute,
    isDemoMode,
    toggleDemoMode,
    refreshAll,
    isLoading,
    selectedCity,
    setActivePage,
  } = useHazard();
  const [clock, setClock] = useState(formatRealTime());

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(formatRealTime());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="glass-panel sticky top-0 z-40 border-b border-cyan-500/20 px-4 lg:px-6 py-2.5 flex items-center justify-between gap-3">
      {/* Title & Brand */}
      <div
        className="flex items-center space-x-3 cursor-pointer"
        onClick={() => setActivePage('overview')}
      >
        <div className="p-2 rounded-xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-400">
          <Globe2 size={22} className="animate-spin-slow" />
        </div>
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-lg lg:text-xl font-bold font-display text-white tracking-wider">
              EARTHWATCH
            </h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold">
              v3.0 GLOBAL
            </span>
          </div>
          <p className="hidden sm:block text-[11px] font-mono text-slate-400">
            Global Earth, Live Weather, Climate & Multi-Hazard Intelligence Platform
          </p>
        </div>
      </div>

      {/* Real Time Clock & Active City Pill */}
      <div className="hidden xl:flex items-center space-x-3 text-xs font-mono">
        <button
          onClick={() => setActivePage('live-weather')}
          className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-cyan-950/50 hover:bg-cyan-900/50 border border-cyan-500/30 text-cyan-200 transition-colors"
          title="Open Live Weather Monitor for active location"
        >
          <MapPin size={14} className="text-cyan-400" />
          <span className="font-semibold">{selectedCity.name}</span>
          {selectedCity.country && <span className="text-slate-400">({selectedCity.country})</span>}
        </button>

        <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-slate-900/80 border border-cyan-500/30 shadow-inner">
          <Clock size={14} className="text-cyan-400 animate-pulse" />
          <div className="flex items-center space-x-2">
            <span className="text-cyan-300 font-bold text-xs tracking-wide">{clock.local}</span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-400">{clock.dateStr}</span>
            <span className="px-1.5 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/20 text-[10px] text-cyan-400">
              {clock.utc}
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2 px-2.5 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span className="text-emerald-400 font-semibold text-[11px]">LIVE STREAM</span>
        </div>
      </div>

      {/* Controls: Audio, Demo Mode, Refresh */}
      <div className="flex items-center space-x-2">
        <button
          onClick={toggleDemoMode}
          className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-colors flex items-center space-x-1.5 ${
            isDemoMode
              ? 'bg-amber-950/50 border-amber-500/50 text-amber-300'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
          title="Toggle between live open APIs and local cached mode"
        >
          <Database size={14} />
          <span className="hidden sm:inline">{isDemoMode ? 'CACHED MODE' : 'LIVE APIS'}</span>
        </button>

        <button
          onClick={toggleAudioMute}
          className={`p-2 rounded-lg border text-xs transition-colors ${
            isAudioMuted
              ? 'bg-slate-900 border-slate-800 text-slate-500'
              : 'bg-cyan-950/50 border-cyan-500/40 text-cyan-300'
          }`}
          title={isAudioMuted ? 'Unmute Emergency Siren' : 'Mute Emergency Siren'}
        >
          {isAudioMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>

        <button
          onClick={() => refreshAll()}
          disabled={isLoading}
          className="p-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/40 border border-cyan-500/30 text-cyan-300 transition-colors"
          title="Manual Force Refresh"
        >
          <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>
    </header>
  );
};
