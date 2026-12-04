import React, { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';
import { MagnitudeScatter } from '../analytics/MagnitudeScatter';
import { RiskGauge } from '../analytics/RiskGauge';
import { HazardMixChart } from '../analytics/HazardMixChart';
import { TopRegionsChart } from '../analytics/TopRegionsChart';
import { ContinentRadar } from '../analytics/ContinentRadar';
import { HazardSankey } from '../analytics/HazardSankey';
import { HierarchyChart } from '../analytics/HierarchyChart';
import { CalendarHeatmap } from '../analytics/CalendarHeatmap';
import { TimeSeriesChart } from '../analytics/TimeSeriesChart';
import { RegionalRiskChoropleth } from '../analytics/RegionalRiskChoropleth';
import { Activity, Flame, CloudLightning, AlertOctagon, Mountain, BarChart3, MapPin } from 'lucide-react';

interface DomainConfig {
  title: string;
  subtitle: string;
  types: string[];
  icon: React.ReactNode;
}

const DOMAIN_CONFIGS: Record<string, DomainConfig> = {
  earthquakes: {
    title: 'EARTHQUAKE & SEISMIC MONITOR',
    subtitle: 'USGS real-time seismic feed: magnitude distribution, focal depth, and tsunami advisory flags',
    types: ['earthquake'],
    icon: <Activity size={20} className="text-orange-400" />,
  },
  wildfires: {
    title: 'WILDFIRE & THERMAL ANOMALY MONITOR',
    subtitle: 'NASA FIRMS VIIRS & NASA EONET active wildfire hotspots and Fire Radiative Power (MW)',
    types: ['wildfire'],
    icon: <Flame size={20} className="text-red-400" />,
  },
  'extreme-weather': {
    title: 'EXTREME WEATHER MONITOR',
    subtitle: 'Severe convective storms, extreme wind gusts, and temperature extreme advisories',
    types: ['severe_storm', 'monsoon_rain'],
    icon: <CloudLightning size={20} className="text-blue-400" />,
  },
  tsunamis: {
    title: 'TSUNAMI WARNING & COASTAL SEISMIC MONITOR',
    subtitle: 'GDACS Tsunami alerts + USGS seismic events with active tsunami advisory flags',
    types: ['tsunami'],
    icon: <AlertOctagon size={20} className="text-pink-400" />,
  },
  geological: {
    title: 'GEOLOGICAL HAZARDS (VOLCANOES & LANDSLIDES)',
    subtitle: 'Active volcanic eruptions/unrest and landslide reports from NASA EONET v3 & GDACS',
    types: ['volcano', 'landslide'],
    icon: <Mountain size={20} className="text-rose-400" />,
  },
};

export const HazardDomainView: React.FC<{ domain: keyof typeof DOMAIN_CONFIGS }> = ({ domain }) => {
  const { allEvents, setSelectedEvent } = useHazard();
  const cfg = DOMAIN_CONFIGS[domain];

  const filtered = useMemo(() => {
    if (domain === 'tsunamis') {
      return allEvents.filter((e) => {
        if (e.hazard_type === 'tsunami') return true;
        if (e.hazard_type === 'earthquake' && e.metadata_json) {
          try {
            const m = JSON.parse(e.metadata_json);
            return Number(m.tsunami) === 1;
          } catch {
            return false;
          }
        }
        return false;
      });
    }
    return allEvents.filter((e) => cfg.types.includes(e.hazard_type));
  }, [allEvents, domain, cfg.types]);

  const regionChartOption = useMemo(() => {
    const counts: Record<string, number> = {};
    filtered.forEach((e) => {
      const r = e.region || 'Global';
      counts[r] = (counts[r] || 0) + 1;
    });
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
      grid: { left: '3%', right: '4%', bottom: '5%', top: '12%', containLabel: true },
      xAxis: { type: 'category', data: entries.map((x) => x[0]), axisLabel: { color: '#94a3b8', fontSize: 10 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
      series: [{ type: 'bar', data: entries.map((x) => x[1]), itemStyle: { color: '#22d3ee' } }],
    };
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            {cfg.icon}
            <span>{cfg.title}</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">{cfg.subtitle}</p>
        </div>
        <div className="px-3 py-1.5 rounded-lg bg-cyan-950/50 border border-cyan-500/30 text-xs font-mono text-cyan-300 font-bold">
          {filtered.length} RECORDED EVENTS
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">REGIONAL EVENT DISTRIBUTION</div>
          <div className="h-56">
            <ReactECharts option={regionChartOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        {domain === 'earthquakes' ? (
          <MagnitudeScatter />
        ) : (
          <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 flex flex-col justify-center text-xs font-mono space-y-2">
            <div className="text-cyan-300 font-bold">SEVERITY SUMMARY</div>
            {(['extreme', 'high', 'moderate', 'low'] as const).map((lvl) => {
              const cnt = filtered.filter((e) => e.severity_level === lvl).length;
              const pct = filtered.length ? (cnt / filtered.length) * 100 : 0;
              return (
                <div key={lvl} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="uppercase text-slate-300">{lvl}</span>
                    <span className="text-slate-400">{cnt} ({pct.toFixed(1)}%)</span>
                  </div>
                  <div className="w-full h-2 rounded bg-slate-900 overflow-hidden">
                    <div
                      className={`h-full ${lvl === 'extreme' ? 'bg-red-500' : lvl === 'high' ? 'bg-orange-500' : lvl === 'moderate' ? 'bg-amber-400' : 'bg-cyan-400'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono overflow-x-auto">
        <div className="text-cyan-300 font-bold mb-3">EVENT FEED INSPECTOR (CLICK ANY ROW FOR DETAILS)</div>
        {filtered.length === 0 ? (
          <div className="text-slate-400 py-4">No events matching this hazard category in the current database window.</div>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800">
                <th className="pb-2">TITLE</th>
                <th className="pb-2">REGION</th>
                <th className="pb-2">COORDS</th>
                <th className="pb-2">VALUE</th>
                <th className="pb-2">SEVERITY</th>
                <th className="pb-2">SOURCE</th>
                <th className="pb-2">TIMESTAMP (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.slice(0, 60).map((ev) => (
                <tr key={ev.event_id} onClick={() => setSelectedEvent(ev)} className="hover:bg-slate-900/60 cursor-pointer">
                  <td className="py-2 text-white font-semibold max-w-sm truncate">{ev.title}</td>
                  <td className="py-2 text-slate-300">{ev.region}</td>
                  <td className="py-2 text-slate-400">{ev.lat.toFixed(2)}°, {ev.lon.toFixed(2)}°</td>
                  <td className="py-2 text-cyan-300">{ev.magnitude_or_value} {ev.unit}</td>
                  <td className="py-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                      ev.severity_level === 'extreme' ? 'bg-red-500/20 text-red-300' :
                      ev.severity_level === 'high' ? 'bg-orange-500/20 text-orange-300' :
                      ev.severity_level === 'moderate' ? 'bg-amber-500/20 text-amber-300' : 'bg-cyan-500/20 text-cyan-300'
                    }`}>
                      {ev.severity_score}/100 ({ev.severity_level})
                    </span>
                  </td>
                  <td className="py-2 text-slate-400">{ev.source}</td>
                  <td className="py-2 text-slate-400">{ev.timestamp_utc.slice(0, 19).replace('T', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export const GlobalRegionalAnalytics: React.FC<{ mode: 'global' | 'regional' }> = ({ mode }) => {
  const { filters, setFilters, events } = useHazard();

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            {mode === 'global' ? <BarChart3 size={20} className="text-cyan-400" /> : <MapPin size={20} className="text-cyan-400" />}
            <span>{mode === 'global' ? 'GLOBAL MULTI-HAZARD ANALYTICS SUITE' : `REGIONAL ANALYTICS — ${filters.region.toUpperCase()}`}</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Interactive statistical & spatial hazard visualizations responding to FilterBar ({events.length} active events)
          </p>
        </div>

        {mode === 'regional' && (
          <select
            value={filters.region}
            onChange={(e) => setFilters((prev) => ({ ...prev, region: e.target.value }))}
            className="bg-slate-900 border border-cyan-500/40 rounded-lg px-3 py-1.5 text-xs font-mono text-cyan-200"
          >
            {['All', 'Asia', 'Southeast Asia', 'North America', 'South America', 'Europe', 'Africa', 'Oceania'].map((r) => (
              <option key={r} value={r}>{r === 'All' ? 'All Global Regions' : r}</option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <RiskGauge />
        <RegionalRiskChoropleth />
        <TimeSeriesChart />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <HazardMixChart />
        <TopRegionsChart />
        <ContinentRadar />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <MagnitudeScatter />
        <HazardSankey />
        <HierarchyChart />
      </div>
      <CalendarHeatmap />
    </div>
  );
};
