import React, { useState } from 'react';
import { useHazard } from '../../context/HazardContext';
import { PageId } from '../../types';
import {
  LayoutDashboard,
  Globe2,
  Map,
  CloudSun,
  ThermometerSun,
  GitCompare,
  CloudRain,
  Wind,
  TrendingUp,
  Flame,
  Waves,
  Sprout,
  Factory,
  Anchor,
  Satellite,
  Sun,
  Activity,
  CloudLightning,
  AlertOctagon,
  Mountain,
  BarChart3,
  MapPin,
  Network,
  ShieldAlert,
  History,
  Database,
  BellRing,
  FileSpreadsheet,
  HeartPulse,
  Settings,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';

interface NavGroup {
  title: string;
  items: { id: PageId; label: string; icon: React.ReactNode }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Core Exploration',
    items: [
      { id: 'overview', label: 'Global Overview', icon: <LayoutDashboard size={15} /> },
      { id: 'globe-3d', label: '3D Earth Explorer', icon: <Globe2 size={15} /> },
      { id: 'world-2d', label: '2D World Explorer', icon: <Map size={15} /> },
      { id: 'weather-map', label: 'Global Weather Map', icon: <CloudSun size={15} /> },
    ],
  },
  {
    title: 'Weather',
    items: [
      { id: 'live-weather', label: 'Live Weather Monitor', icon: <ThermometerSun size={15} /> },
      { id: 'city-compare', label: 'City Weather Comparison', icon: <GitCompare size={15} /> },
      { id: 'monsoon-rain', label: 'Monsoon & Rainfall', icon: <CloudRain size={15} /> },
      { id: 'cyclone-storm', label: 'Cyclone & Storm Monitor', icon: <Wind size={15} /> },
    ],
  },
  {
    title: 'Environment',
    items: [
      { id: 'climate-explorer', label: 'Global Climate Explorer', icon: <TrendingUp size={15} /> },
      { id: 'climate-change', label: 'Climate Change Analysis', icon: <TrendingUp size={15} /> },
      { id: 'flood-river', label: 'Flood & River Monitor', icon: <Waves size={15} /> },
      { id: 'drought-veg', label: 'Drought & Vegetation', icon: <Sprout size={15} /> },
      { id: 'air-quality', label: 'Air Quality Monitor', icon: <Factory size={15} /> },
      { id: 'ocean-marine', label: 'Ocean & Marine Monitor', icon: <Anchor size={15} /> },
      { id: 'satellite-intel', label: 'Satellite Intelligence', icon: <Satellite size={15} /> },
      { id: 'space-weather', label: 'Solar & Space Weather', icon: <Sun size={15} /> },
    ],
  },
  {
    title: 'Natural Hazards',
    items: [
      { id: 'earthquakes', label: 'Earthquake Monitor', icon: <Activity size={15} /> },
      { id: 'wildfires', label: 'Wildfire Monitor', icon: <Flame size={15} /> },
      { id: 'extreme-weather', label: 'Extreme Weather', icon: <CloudLightning size={15} /> },
      { id: 'tsunamis', label: 'Tsunami Monitor', icon: <AlertOctagon size={15} /> },
      { id: 'geological', label: 'Geological Hazards', icon: <Mountain size={15} /> },
    ],
  },
  {
    title: 'Analytics',
    items: [
      { id: 'global-analytics', label: 'Global Analytics', icon: <BarChart3 size={15} /> },
      { id: 'regional-analytics', label: 'Regional Analytics', icon: <MapPin size={15} /> },
      { id: 'multi-hazard', label: 'Multi-Hazard Analysis', icon: <Network size={15} /> },
      { id: 'risk-impact', label: 'Global Risk & Impact', icon: <ShieldAlert size={15} /> },
      { id: 'time-machine', label: 'Historical Earth Explorer', icon: <History size={15} /> },
      { id: 'dhv-showcase', label: 'Data Handling & Viz', icon: <Database size={15} /> },
    ],
  },
  {
    title: 'System',
    items: [
      { id: 'alert-center', label: 'Alert Center', icon: <BellRing size={15} /> },
      { id: 'reports', label: 'Environmental Reports', icon: <FileSpreadsheet size={15} /> },
      { id: 'data-health', label: 'Data Source Health', icon: <HeartPulse size={15} /> },
      { id: 'settings', label: 'Settings & Configuration', icon: <Settings size={15} /> },
    ],
  },
];

export const Sidebar: React.FC = () => {
  const { activePage, setActivePage, sidebarCollapsed, setSidebarCollapsed } = useHazard();
  const [navFilter, setNavFilter] = useState('');

  const q = navFilter.trim().toLowerCase();

  return (
    <aside
      className={`shrink-0 border-r border-cyan-500/15 bg-slate-950/90 backdrop-blur-md transition-all duration-200 flex flex-col ${
        sidebarCollapsed ? 'w-14' : 'w-60'
      }`}
    >
      {/* Top Collapse & Module Search */}
      <div className="p-2.5 border-b border-slate-800/80 flex items-center justify-between gap-2">
        {!sidebarCollapsed && (
          <div className="relative flex-1">
            <Search size={12} className="absolute left-2 top-2 text-slate-500" />
            <input
              type="text"
              value={navFilter}
              onChange={(e) => setNavFilter(e.target.value)}
              placeholder="Find module..."
              className="w-full pl-6 pr-2 py-1 bg-slate-900 border border-slate-800 rounded-md text-[11px] font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
        )}
        <button
          onClick={() => setSidebarCollapsed((c) => !c)}
          className="p-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-cyan-400"
          title={sidebarCollapsed ? 'Expand Navigation' : 'Collapse Navigation'}
        >
          {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 overflow-y-auto py-2 px-2 space-y-3">
        {NAV_GROUPS.map((group) => {
          const filtered = group.items.filter(
            (item) => !q || item.label.toLowerCase().includes(q) || group.title.toLowerCase().includes(q)
          );
          if (filtered.length === 0) return null;

          return (
            <div key={group.title} className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-2 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {filtered.map((item) => {
                  const isActive = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActivePage(item.id)}
                      title={item.label}
                      className={`w-full flex items-center ${
                        sidebarCollapsed ? 'justify-center px-1.5' : 'space-x-2.5 px-2.5'
                      } py-1.5 rounded-lg text-xs font-mono transition-all ${
                        isActive
                          ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 shadow-sm'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/70 border border-transparent'
                      }`}
                    >
                      <span className={isActive ? 'text-cyan-400 shrink-0' : 'text-slate-500 shrink-0'}>
                        {item.icon}
                      </span>
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
