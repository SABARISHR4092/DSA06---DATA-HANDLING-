import React from 'react';
import { useHazard } from '../../context/HazardContext';
import { Filter, Search, RotateCcw, Sliders } from 'lucide-react';

const REGIONS = ['All', 'Asia', 'Southeast Asia', 'North America', 'South America', 'Europe', 'Africa', 'Oceania'];

const HAZARDS = [
  { id: 'earthquake', label: 'Quakes' },
  { id: 'wildfire', label: 'Wildfires' },
  { id: 'cyclone', label: 'Cyclones' },
  { id: 'monsoon_rain', label: 'Monsoon Rain' },
  { id: 'flood', label: 'Floods' },
  { id: 'volcano', label: 'Volcanoes' },
  { id: 'air_quality', label: 'Air Quality' },
  { id: 'drought', label: 'Drought' }
];

export const FilterBar: React.FC = () => {
  const { filters, setFilters, refreshAll } = useHazard();

  const handleTimeWindow = (w: '24h' | '7d' | '30d' | 'all') => {
    setFilters(prev => ({ ...prev, time_window: w }));
  };

  const handleRegionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setFilters(prev => ({ ...prev, region: e.target.value }));
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFilters(prev => ({ ...prev, search: e.target.value }));
  };

  const handleSeveritySlider = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFilters(prev => ({ ...prev, min_severity: parseFloat(e.target.value) }));
  };

  const toggleHazardType = (hId: string) => {
    setFilters(prev => {
      const exists = prev.hazard_types.includes(hId);
      const next = exists ? prev.hazard_types.filter(id => id !== hId) : [...prev.hazard_types, hId];
      return { ...prev, hazard_types: next };
    });
  };

  const resetFilters = () => {
    setFilters({
      hazard_types: [],
      min_severity: 0,
      severity_levels: [],
      time_window: '24h',
      region: 'All',
      search: ''
    });
  };

  return (
    <div className="glass-panel border-b border-cyan-500/15 px-6 py-2.5 text-xs font-mono flex flex-wrap items-center justify-between gap-3">
      {/* Time Window Tabs */}
      <div className="flex items-center space-x-1 bg-slate-900/60 p-1 rounded-lg border border-slate-800">
        {(['24h', '7d', '30d', 'all'] as const).map(w => (
          <button
            key={w}
            onClick={() => handleTimeWindow(w)}
            className={`px-2.5 py-1 rounded text-xs transition-colors uppercase ${
              filters.time_window === w
                ? 'bg-cyan-500 text-black font-bold shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {w}
          </button>
        ))}
      </div>

      {/* Hazard Type Quick Chips */}
      <div className="hidden xl:flex items-center space-x-1.5 overflow-x-auto">
        {HAZARDS.map(h => {
          const active = filters.hazard_types.length === 0 || filters.hazard_types.includes(h.id);
          return (
            <button
              key={h.id}
              onClick={() => toggleHazardType(h.id)}
              className={`px-2.5 py-1 rounded-md border text-[11px] transition-colors ${
                active
                  ? 'bg-cyan-950/40 border-cyan-500/40 text-cyan-200'
                  : 'bg-slate-900/40 border-slate-800 text-slate-500'
              }`}
            >
              {h.label}
            </button>
          );
        })}
      </div>

      {/* Region Dropdown & Severity Slider */}
      <div className="flex items-center space-x-4">
        {/* Region */}
        <select
          value={filters.region}
          onChange={handleRegionChange}
          className="bg-slate-900 border border-slate-800 text-slate-300 rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:border-cyan-500"
        >
          {REGIONS.map(r => (
            <option key={r} value={r}>
              {r === 'All' ? 'Global (All Regions)' : r}
            </option>
          ))}
        </select>

        {/* Min Severity Slider */}
        <div className="hidden sm:flex items-center space-x-2">
          <span className="text-slate-400">MIN SEVERITY:</span>
          <input
            type="range"
            min="0"
            max="80"
            step="5"
            value={filters.min_severity}
            onChange={handleSeveritySlider}
            className="w-20 h-1 bg-slate-800 rounded accent-cyan-400 cursor-pointer"
          />
          <span className="text-cyan-400 font-bold w-6">{filters.min_severity}</span>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-2 text-slate-500" />
          <input
            type="text"
            placeholder="Search events..."
            value={filters.search}
            onChange={handleSearchChange}
            className="pl-7 pr-3 py-1 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 w-36 sm:w-44"
          />
        </div>

        {/* Reset */}
        <button
          onClick={resetFilters}
          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800"
          title="Reset Filters"
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
};
