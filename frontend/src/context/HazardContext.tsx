import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  HazardEvent,
  KPISummary,
  DataQualityRecord,
  HazardFilter,
  GlobeLayers,
  PageId,
  GeoLocationSelection,
} from '../types';
import { fetchHazards, fetchKPIs, fetchDataQuality } from '../services/api';
import { wsClient } from '../services/websocket';
import { alertSound } from '../components/audio/alertSound';

interface PlaybackState {
  isPlaying: boolean;
  progress: number; // 0 to 100
  speed: number; // 1, 5, 10
  currentReplayTime: string | null;
}

interface HazardContextType {
  events: HazardEvent[];
  allEvents: HazardEvent[];
  kpis: KPISummary | null;
  dataQuality: DataQualityRecord[];
  filters: HazardFilter;
  setFilters: React.Dispatch<React.SetStateAction<HazardFilter>>;
  layers: GlobeLayers;
  setLayers: React.Dispatch<React.SetStateAction<GlobeLayers>>;
  selectedEvent: HazardEvent | null;
  setSelectedEvent: (ev: HazardEvent | null) => void;
  playback: PlaybackState;
  setPlayback: React.Dispatch<React.SetStateAction<PlaybackState>>;
  activeAlert: HazardEvent | null;
  dismissAlert: () => void;
  isAudioMuted: boolean;
  toggleAudioMute: () => void;
  isDemoMode: boolean;
  toggleDemoMode: () => void;
  refreshAll: () => Promise<void>;
  isLoading: boolean;
  // V3 Navigation & Global City/Unit State
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  selectedCity: GeoLocationSelection;
  setSelectedCity: (city: GeoLocationSelection) => void;
  selectCityAndOpenWeather: (city: GeoLocationSelection) => void;
  units: 'metric' | 'imperial';
  setUnits: (u: 'metric' | 'imperial') => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
}

const defaultFilters: HazardFilter = {
  hazard_types: [],
  min_severity: 0,
  severity_levels: [],
  time_window: '24h',
  region: 'All',
  search: '',
};

const defaultLayers: GlobeLayers = {
  earthquakes: true,
  wildfires: true,
  cyclones: true,
  severeStorms: true,
  monsoon: true,
  floods: true,
  volcanoes: true,
  landslides: true,
  tsunamis: true,
  droughts: true,
  airQuality: true,
  hexDensity: false,
  heatLayer: true,
  terminator: true,
  cloudLayer: true,
  dayNightLighting: true,
  cityLights: true,
  autoRotate: false,
  atmosphereGlow: true,
};

const defaultCity: GeoLocationSelection = {
  name: 'Chennai',
  latitude: 13.0827,
  longitude: 80.2707,
  country: 'India',
  country_code: 'IN',
  country_iso3: 'IND',
  continent: 'Asia',
  admin1: 'Tamil Nadu',
  admin2: 'Chennai',
  timezone: 'Asia/Kolkata',
};

const HazardContext = createContext<HazardContextType | undefined>(undefined);

export const HazardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [allEvents, setAllEvents] = useState<HazardEvent[]>([]);
  const [kpis, setKpis] = useState<KPISummary | null>(null);
  const [dataQuality, setDataQuality] = useState<DataQualityRecord[]>([]);
  const [filters, setFilters] = useState<HazardFilter>(defaultFilters);
  const [layers, setLayers] = useState<GlobeLayers>(defaultLayers);
  const [selectedEvent, setSelectedEvent] = useState<HazardEvent | null>(null);
  const [activeAlert, setActiveAlert] = useState<HazardEvent | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [activePage, setActivePage] = useState<PageId>('overview');
  const [selectedCity, setSelectedCity] = useState<GeoLocationSelection>(defaultCity);
  const [units, setUnits] = useState<'metric' | 'imperial'>('metric');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  const [playback, setPlayback] = useState<PlaybackState>({
    isPlaying: false,
    progress: 100,
    speed: 1,
    currentReplayTime: null,
  });

  const selectCityAndOpenWeather = useCallback((city: GeoLocationSelection) => {
    setSelectedCity(city);
    setActivePage('live-weather');
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      setIsLoading(true);
      const [evs, kpiData, dqData] = await Promise.all([
        fetchHazards(filters),
        fetchKPIs(),
        fetchDataQuality(),
      ]);
      setAllEvents(evs);
      setKpis(kpiData);
      setDataQuality(dqData);
    } catch (e) {
      console.error('Failed to load hazard data:', e);
    } finally {
      setIsLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    refreshAll();
    wsClient.connect();

    const unsubscribe = wsClient.subscribe((payload) => {
      if (payload.type === 'HAZARD_UPDATE' && payload.data) {
        setAllEvents((prev) => {
          const exists = prev.findIndex((e) => e.event_id === payload.data.event_id);
          if (exists >= 0) {
            const next = [...prev];
            next[exists] = payload.data;
            return next;
          }
          return [payload.data, ...prev];
        });
      } else if (payload.type === 'EMERGENCY_ALERT' && payload.data) {
        setActiveAlert(payload.data);
        alertSound.playExtremeAlertTone();
        setAllEvents((prev) => [payload.data, ...prev.filter((e) => e.event_id !== payload.data.event_id)]);
      }
    });

    const dqInterval = setInterval(() => {
      setDataQuality((prev) =>
        prev.map((item) => ({
          ...item,
          next_refresh_in_seconds: Math.max(0, item.next_refresh_in_seconds - 1),
        }))
      );
    }, 1000);

    return () => {
      unsubscribe();
      clearInterval(dqInterval);
    };
  }, [refreshAll]);

  useEffect(() => {
    if (!playback.isPlaying) return;
    const interval = setInterval(() => {
      setPlayback((prev) => {
        const nextProgress = prev.progress + 0.5 * prev.speed;
        if (nextProgress >= 100) {
          return { ...prev, isPlaying: false, progress: 100, currentReplayTime: null };
        }
        return { ...prev, progress: nextProgress };
      });
    }, 100);
    return () => clearInterval(interval);
  }, [playback.isPlaying, playback.speed]);

  const events = useMemo(() => {
    let result = allEvents.filter((ev) => {
      if (ev.hazard_type === 'earthquake' && !layers.earthquakes) return false;
      if (ev.hazard_type === 'wildfire' && !layers.wildfires) return false;
      if (ev.hazard_type === 'cyclone' && !layers.cyclones) return false;
      if (ev.hazard_type === 'severe_storm' && !layers.severeStorms) return false;
      if (ev.hazard_type === 'monsoon_rain' && !layers.monsoon) return false;
      if (ev.hazard_type === 'flood' && !layers.floods) return false;
      if (ev.hazard_type === 'volcano' && !layers.volcanoes) return false;
      if (ev.hazard_type === 'landslide' && !layers.landslides) return false;
      if (ev.hazard_type === 'tsunami' && !layers.tsunamis) return false;
      if (ev.hazard_type === 'drought' && !layers.droughts) return false;
      if (ev.hazard_type === 'air_quality' && !layers.airQuality) return false;
      return true;
    });

    if (playback.progress < 100 && result.length > 0) {
      const timestamps = result.map((e) => new Date(e.timestamp_utc).getTime()).filter((t) => !isNaN(t));
      if (timestamps.length > 0) {
        const minT = Math.min(...timestamps);
        const maxT = Math.max(...timestamps);
        const cutoffT = minT + (maxT - minT) * (playback.progress / 100);
        result = result.filter((e) => new Date(e.timestamp_utc).getTime() <= cutoffT);
      }
    }
    return result;
  }, [allEvents, layers, playback.progress]);

  const toggleAudioMute = () => {
    const next = !isAudioMuted;
    setIsAudioMuted(next);
    alertSound.setMuted(next);
  };

  const toggleDemoMode = () => {
    setIsDemoMode((prev) => !prev);
  };

  const dismissAlert = () => {
    setActiveAlert(null);
  };

  return (
    <HazardContext.Provider
      value={{
        events,
        allEvents,
        kpis,
        dataQuality,
        filters,
        setFilters,
        layers,
        setLayers,
        selectedEvent,
        setSelectedEvent,
        playback,
        setPlayback,
        activeAlert,
        dismissAlert,
        isAudioMuted,
        toggleAudioMute,
        isDemoMode,
        toggleDemoMode,
        refreshAll,
        isLoading,
        activePage,
        setActivePage,
        selectedCity,
        setSelectedCity,
        selectCityAndOpenWeather,
        units,
        setUnits,
        sidebarCollapsed,
        setSidebarCollapsed,
      }}
    >
      {children}
    </HazardContext.Provider>
  );
};

export const useHazard = () => {
  const ctx = useContext(HazardContext);
  if (!ctx) throw new Error('useHazard must be used within a HazardProvider');
  return ctx;
};
