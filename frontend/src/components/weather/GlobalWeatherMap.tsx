import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Map as MapLibreMap, NavigationControl, GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { fetchGlobalWeatherGrid } from '../../services/api';
import { useHazard } from '../../context/HazardContext';
import { CloudSun, Info, Loader2, RefreshCw } from 'lucide-react';

type WeatherLayerKey =
  | 'temperature_c'
  | 'precipitation_mm'
  | 'precipitation_probability_pct'
  | 'wind_speed_kmh'
  | 'wind_direction_deg'
  | 'humidity_pct'
  | 'pressure_msl_hpa'
  | 'cloud_cover_pct'
  | 'uv_index';

const LAYER_META: Record<WeatherLayerKey, { label: string; unit: string; stops: [number, string][] }> = {
  temperature_c: {
    label: 'Temperature',
    unit: '°C',
    stops: [[-10, '#38bdf8'], [10, '#22d3ee'], [22, '#10b981'], [30, '#f59e0b'], [38, '#ef4444']],
  },
  precipitation_mm: {
    label: 'Rainfall / Precipitation',
    unit: 'mm/h',
    stops: [[0, '#334155'], [0.5, '#38bdf8'], [2, '#06b6d4'], [8, '#3b82f6'], [20, '#a855f7']],
  },
  precipitation_probability_pct: {
    label: 'Precipitation Probability',
    unit: '%',
    stops: [[0, '#334155'], [25, '#38bdf8'], [50, '#06b6d4'], [75, '#3b82f6'], [95, '#8b5cf6']],
  },
  wind_speed_kmh: {
    label: 'Wind Speed',
    unit: 'km/h',
    stops: [[0, '#38bdf8'], [15, '#10b981'], [30, '#eab308'], [50, '#f97316'], [80, '#ef4444']],
  },
  wind_direction_deg: {
    label: 'Wind Direction',
    unit: '°',
    stops: [[0, '#22d3ee'], [90, '#10b981'], [180, '#eab308'], [270, '#f97316'], [359, '#22d3ee']],
  },
  humidity_pct: {
    label: 'Relative Humidity',
    unit: '%',
    stops: [[15, '#f59e0b'], [40, '#eab308'], [65, '#10b981'], [85, '#06b6d4'], [100, '#3b82f6']],
  },
  pressure_msl_hpa: {
    label: 'Atmospheric Pressure (MSL)',
    unit: 'hPa',
    stops: [[985, '#ef4444'], [1002, '#f97316'], [1013, '#22d3ee'], [1024, '#10b981'], [1036, '#a855f7']],
  },
  cloud_cover_pct: {
    label: 'Cloud Cover',
    unit: '%',
    stops: [[0, '#0284c7'], [25, '#38bdf8'], [55, '#94a3b8'], [85, '#cbd5e1'], [100, '#f8fafc']],
  },
  uv_index: {
    label: 'UV Index',
    unit: 'UV',
    stops: [[0, '#10b981'], [3, '#eab308'], [6, '#f97316'], [8, '#ef4444'], [11, '#a855f7']],
  },
};

const TIMELINE_OFFSETS = [
  { offset: 0, label: 'Current' },
  { offset: 6, label: '+6h' },
  { offset: 12, label: '+12h' },
  { offset: 24, label: '+24h' },
  { offset: 48, label: '+48h' },
  { offset: 72, label: '+72h' },
  { offset: 168, label: '7-Day' },
];

export const GlobalWeatherMap: React.FC = () => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLoadedRef = useRef(false);

  const { selectCityAndOpenWeather } = useHazard();
  const [layer, setLayer] = useState<WeatherLayerKey>('temperature_c');
  const [hourOffset, setHourOffset] = useState<number>(0);
  const [gridData, setGridData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showRadarTiles, setShowRadarTiles] = useState(true);
  const [radarTileUrl, setRadarTileUrl] = useState<string | null>(null);
  const [hoveredPt, setHoveredPt] = useState<any>(null);

  const loadGrid = async (offset: number) => {
    setLoading(true);
    try {
      const res = await fetchGlobalWeatherGrid(offset);
      setGridData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGrid(hourOffset);
  }, [hourOffset]);

  // Fetch genuine RainViewer latest weather radar tile frame (if reachable)
  useEffect(() => {
    fetch('https://api.rainviewer.com/public/weather-maps.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const frames = json?.radar?.past;
        if (Array.isArray(frames) && frames.length > 0) {
          const latest = frames[frames.length - 1];
          setRadarTileUrl(`${json.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`);
        }
      })
      .catch(() => setRadarTileUrl(null));
  }, []);

  const pointsGeoJSON = useMemo(() => {
    const pts = gridData?.points || [];
    return {
      type: 'FeatureCollection' as const,
      features: pts.map((p: any) => ({
        type: 'Feature' as const,
        properties: {
          ...p,
          metricVal: p[layer] ?? 0,
        },
        geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
      })),
    };
  }, [gridData, layer]);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: {
        version: 8,
        sources: {
          dark: {
            type: 'raster',
            tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
            tileSize: 256,
          },
        },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#030814' } },
          { id: 'dark-tiles', type: 'raster', source: 'dark', paint: { 'raster-opacity': 0.85 } },
        ],
      },
      center: [25, 18],
      zoom: 1.6,
      attributionControl: false,
    });

    map.addControl(new NavigationControl(), 'top-right');

    map.on('load', () => {
      mapLoadedRef.current = true;
      map.addSource('wx-pts', { type: 'geojson', data: pointsGeoJSON as any });
      map.addLayer({
        id: 'wx-circles',
        type: 'circle',
        source: 'wx-pts',
        paint: {
          'circle-radius': 10,
          'circle-color': '#22d3ee',
          'circle-opacity': 0.85,
          'circle-stroke-color': '#020617',
          'circle-stroke-width': 1.5,
        },
      });
      map.addLayer({
        id: 'wx-labels',
        type: 'symbol',
        source: 'wx-pts',
        layout: {
          'text-field': ['to-string', ['round', ['get', 'metricVal']]],
          'text-size': 10,
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': '#020617',
        },
      });

      map.on('mousemove', 'wx-circles', (e) => {
        map.getCanvas().style.cursor = 'pointer';
        if (e.features && e.features[0]) {
          setHoveredPt(e.features[0].properties);
        }
      });
      map.on('mouseleave', 'wx-circles', () => {
        map.getCanvas().style.cursor = '';
        setHoveredPt(null);
      });
      map.on('click', 'wx-circles', (e) => {
        const p = e.features?.[0]?.properties as any;
        if (p) {
          selectCityAndOpenWeather({
            name: p.name,
            country: p.country,
            latitude: Number(p.lat),
            longitude: Number(p.lon),
          });
        }
      });
    });

    mapRef.current = map;
    return () => {
      mapLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update Radar raster overlay when available & toggled
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (radarTileUrl && showRadarTiles && hourOffset === 0) {
      if (!map.getSource('rainviewer')) {
        map.addSource('rainviewer', { type: 'raster', tiles: [radarTileUrl], tileSize: 256 });
        map.addLayer({ id: 'rainviewer-layer', type: 'raster', source: 'rainviewer', paint: { 'raster-opacity': 0.58 } }, 'wx-circles');
      } else {
        map.setLayoutProperty('rainviewer-layer', 'visibility', 'visible');
      }
    } else if (map.getLayer('rainviewer-layer')) {
      map.setLayoutProperty('rainviewer-layer', 'visibility', 'none');
    }
  }, [radarTileUrl, showRadarTiles, hourOffset]);

  // Update points and color ramp when layer or gridData changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const src = map.getSource('wx-pts') as GeoJSONSource | undefined;
    src?.setData(pointsGeoJSON as any);

    const stops = LAYER_META[layer].stops;
    const expr: any = ['interpolate', ['linear'], ['get', 'metricVal']];
    stops.forEach(([val, col]) => {
      expr.push(val, col);
    });
    if (map.getLayer('wx-circles')) {
      map.setPaintProperty('wx-circles', 'circle-color', expr);
    }
  }, [pointsGeoJSON, layer]);

  const meta = LAYER_META[layer];

  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <CloudSun size={20} className="text-cyan-400" />
            <span>GLOBAL WEATHER VISUALIZATION MAP</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            54-point Open-Meteo NWP synoptic monitoring network + RainViewer precipitation radar tiles (click any station to open Live Weather)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowRadarTiles((s) => !s)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-mono ${
              showRadarTiles ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            Radar Layer: {showRadarTiles && hourOffset === 0 ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => loadGrid(hourOffset)}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-cyan-600/30 border border-cyan-400/50 text-xs font-mono text-cyan-200 flex items-center space-x-1"
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Weather Parameter Layer Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(LAYER_META) as WeatherLayerKey[]).map((k) => (
          <button
            key={k}
            onClick={() => setLayer(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
              layer === k
                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-bold'
                : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {LAYER_META[k].label} ({LAYER_META[k].unit})
          </button>
        ))}
      </div>

      {/* Forecast Timeline */}
      <div className="glass-panel rounded-xl p-3 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-400 mr-2">FORECAST TIMELINE:</span>
          {TIMELINE_OFFSETS.map((t) => (
            <button
              key={t.offset}
              onClick={() => setHourOffset(t.offset)}
              className={`px-3 py-1 rounded-md border ${
                hourOffset === t.offset
                  ? 'bg-cyan-500 text-black font-bold border-cyan-400'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center space-x-3 text-[11px] text-slate-400">
          <span className="px-2 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/30 text-cyan-300">
            {gridData?.data_type || 'Model-Derived'}
          </span>
          <span>Valid: {gridData?.valid_time_utc || '--'}</span>
        </div>
      </div>

      {/* Map Container */}
      <div className="relative rounded-xl overflow-hidden border border-cyan-500/25 h-[560px] bg-slate-950">
        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Hover Station Readout */}
        {hoveredPt && (
          <div className="absolute top-3 left-3 p-3 rounded-xl bg-slate-950/92 border border-cyan-500/40 text-xs font-mono shadow-xl pointer-events-none z-10 min-w-[230px]">
            <div className="text-white font-bold">
              {hoveredPt.name}, {hoveredPt.country}
            </div>
            <div className="text-cyan-300 text-base font-bold mt-0.5">
              {meta.label}: {hoveredPt[layer] ?? '--'} {meta.unit}
            </div>
            <div className="text-[10px] text-slate-400 mt-1 space-y-0.5">
              <div>Temp: {hoveredPt.temperature_c}°C • Humidity: {hoveredPt.humidity_pct}%</div>
              <div>Wind: {hoveredPt.wind_speed_kmh} km/h @ {hoveredPt.wind_direction_deg}°</div>
              <div>Precip: {hoveredPt.precipitation_mm} mm ({hoveredPt.precipitation_probability_pct}%) • Pressure: {hoveredPt.pressure_msl_hpa} hPa</div>
              <div className="text-cyan-400 pt-1">Click marker to open full Live Weather Monitor</div>
            </div>
          </div>
        )}

        {/* Color Legend */}
        <div className="absolute bottom-3 left-3 p-2.5 rounded-lg bg-slate-950/90 border border-cyan-500/25 text-[10px] font-mono z-10">
          <div className="text-slate-300 font-bold mb-1">
            {meta.label} ({meta.unit})
          </div>
          <div className="flex items-center space-x-2">
            {meta.stops.map(([v, c]) => (
              <div key={v} className="flex items-center space-x-1">
                <span className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: c }} />
                <span className="text-slate-400">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="px-3 py-2 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] font-mono text-slate-400 flex items-center space-x-2">
        <Info size={14} className="text-cyan-400 shrink-0" />
        <span>
          <strong>Source & Methodology:</strong> Discrete global synoptic grid values from Open-Meteo Forecast API (not fabricated interpolated surfaces). Radar precipitation overlay (when active at Current 0h) served via RainViewer public radar mosaic.
        </span>
      </div>
    </div>
  );
};
