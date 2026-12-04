import React from 'react';
import { HazardProvider, useHazard } from './context/HazardContext';
import { Header } from './components/layout/Header';
import { AlertTicker } from './components/layout/AlertTicker';
import { FilterBar } from './components/layout/FilterBar';
import { Sidebar } from './components/layout/Sidebar';
import { KpiCards } from './components/analytics/KpiCards';
import { GlobeViewer } from './components/globe/GlobeViewer';
import { GlobeControls } from './components/globe/GlobeControls';
import { EventDetailModal } from './components/globe/EventDetailModal';
import { WorldMap2D } from './components/maps/WorldMap2D';
import { LiveWeatherMonitor } from './components/weather/LiveWeatherMonitor';
import { CityComparison } from './components/weather/CityComparison';
import { GlobalWeatherMap } from './components/weather/GlobalWeatherMap';
import { ClimateExplorer } from './components/environment/ClimateExplorer';
import { MonsoonRainfall } from './components/environment/MonsoonRainfall';
import { CycloneMonitor } from './components/environment/CycloneMonitor';
import { SatelliteIntel } from './components/environment/SatelliteIntel';
import { FloodDroughtMonitor } from './components/environment/FloodDroughtMonitor';
import {
  AirQualityMonitor,
  OceanMarineMonitor,
  SpaceWeatherMonitor,
} from './components/monitoring/SpecializedMonitors';
import { HazardDomainView, GlobalRegionalAnalytics } from './components/hazards/HazardDomainView';
import { TimeMachine } from './components/analytics/TimeMachine';
import { RiskImpact } from './components/analytics/RiskImpact';
import { MultiHazardCorrelation } from './components/analytics/MultiHazardCorrelation';
import { DhvShowcase } from './components/analytics/DhvShowcase';
import {
  AlertCenter,
  EnvironmentalReports,
  DataSourceHealth,
  SettingsPanel,
} from './components/system/SystemModules';
import { RiskGauge } from './components/analytics/RiskGauge';
import { TimeSeriesChart } from './components/analytics/TimeSeriesChart';
import { HazardMixChart } from './components/analytics/HazardMixChart';
import { TopRegionsChart } from './components/analytics/TopRegionsChart';
import { MagnitudeScatter } from './components/analytics/MagnitudeScatter';
import { ContinentRadar } from './components/analytics/ContinentRadar';
import { HierarchyChart } from './components/analytics/HierarchyChart';
import { CalendarHeatmap } from './components/analytics/CalendarHeatmap';
import { RegionalRiskChoropleth } from './components/analytics/RegionalRiskChoropleth';
import { HazardSankey } from './components/analytics/HazardSankey';
import { DataQualityPanel } from './components/analytics/DataQualityPanel';
import { Info } from 'lucide-react';

const OverviewPage: React.FC = () => (
  <div className="space-y-6">
    <KpiCards />

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 flex flex-col space-y-4">
        <div className="h-[580px] w-full">
          <GlobeViewer />
        </div>
        <GlobeControls />
      </div>

      <div className="lg:col-span-4 flex flex-col space-y-6">
        <RiskGauge />
        <RegionalRiskChoropleth />
        <TimeSeriesChart />
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <HazardMixChart />
      <TopRegionsChart />
      <ContinentRadar />
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <MagnitudeScatter />
      <HazardSankey />
      <HierarchyChart />
    </div>

    <CalendarHeatmap />
    <DataQualityPanel />

    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono text-slate-400 space-y-2">
      <div className="flex items-center space-x-2 text-cyan-300 font-bold">
        <Info size={16} className="text-cyan-400" />
        <span>DATA HANDLING & VISUALIZATION CAPSTONE // HONEST SCOPE & METHODOLOGY</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-1 text-[11px] leading-relaxed">
        <div>
          <span className="text-slate-200 font-semibold block mb-0.5">1. NEAR REAL-TIME MONITORING:</span>
          This system aggregates and monitors active global natural hazards in near real time. It is not an earthquake or cyclone prediction model.
        </div>
        <div>
          <span className="text-slate-200 font-semibold block mb-0.5">2. SATELLITE FIRE LATENCY:</span>
          NASA FIRMS VIIRS satellite orbital passes lag actual wildfire ignition by 2 to 4 hours depending on satellite overpass timing.
        </div>
        <div>
          <span className="text-slate-200 font-semibold block mb-0.5">3. DERIVED MONSOON METRIC:</span>
          No single authoritative global monsoon API exists. Monsoon activity is derived from real-time precipitation intensity (&gt; 0.1 mm/h) over geographically bounded monsoon troughs.
        </div>
        <div>
          <span className="text-slate-200 font-semibold block mb-0.5">4. RULE-BASED SEVERITY:</span>
          Hazard severity (0–100) is evaluated using deterministic domain rules documented in <code className="text-cyan-300">severity_rules.json</code> rather than arbitrary scaling.
        </div>
      </div>
    </div>
  </div>
);

const PageRouter: React.FC = () => {
  const { activePage } = useHazard();

  switch (activePage) {
    // Core Exploration
    case 'overview':
      return <OverviewPage />;
    case 'globe-3d':
      return (
        <div className="space-y-4">
          <div className="h-[calc(100vh-260px)] min-h-[560px] w-full">
            <GlobeViewer heightClass="h-full min-h-[560px]" />
          </div>
          <GlobeControls />
        </div>
      );
    case 'world-2d':
      return <WorldMap2D />;
    case 'weather-map':
      return <GlobalWeatherMap />;

    // Weather
    case 'live-weather':
      return <LiveWeatherMonitor />;
    case 'city-compare':
      return <CityComparison />;
    case 'monsoon-rain':
      return <MonsoonRainfall />;
    case 'cyclone-storm':
      return <CycloneMonitor />;

    // Environment
    case 'climate-explorer':
      return <ClimateExplorer mode="explorer" />;
    case 'climate-change':
      return <ClimateExplorer mode="change" />;
    case 'flood-river':
      return <FloodDroughtMonitor mode="flood" />;
    case 'drought-veg':
      return <FloodDroughtMonitor mode="drought" />;
    case 'air-quality':
      return <AirQualityMonitor />;
    case 'ocean-marine':
      return <OceanMarineMonitor />;
    case 'satellite-intel':
      return <SatelliteIntel />;
    case 'space-weather':
      return <SpaceWeatherMonitor />;

    // Natural Hazards
    case 'earthquakes':
      return <HazardDomainView domain="earthquakes" />;
    case 'wildfires':
      return <HazardDomainView domain="wildfires" />;
    case 'extreme-weather':
      return <HazardDomainView domain="extreme-weather" />;
    case 'tsunamis':
      return <HazardDomainView domain="tsunamis" />;
    case 'geological':
      return <HazardDomainView domain="geological" />;

    // Analytics
    case 'global-analytics':
      return <GlobalRegionalAnalytics mode="global" />;
    case 'regional-analytics':
      return <GlobalRegionalAnalytics mode="regional" />;
    case 'multi-hazard':
      return <MultiHazardCorrelation />;
    case 'risk-impact':
      return <RiskImpact />;
    case 'time-machine':
      return <TimeMachine />;
    case 'dhv-showcase':
      return <DhvShowcase />;

    // System
    case 'alert-center':
      return <AlertCenter />;
    case 'reports':
      return <EnvironmentalReports />;
    case 'data-health':
      return <DataSourceHealth />;
    case 'settings':
      return <SettingsPanel />;

    default:
      return <OverviewPage />;
  }
};

const DashboardContent: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <Header />
      <AlertTicker />
      <FilterBar />

      <div className="flex flex-1 min-h-0">
        <Sidebar />
        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden max-w-[1920px] mx-auto w-full">
          <PageRouter />
        </main>
      </div>

      <EventDetailModal />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <HazardProvider>
      <DashboardContent />
    </HazardProvider>
  );
};
