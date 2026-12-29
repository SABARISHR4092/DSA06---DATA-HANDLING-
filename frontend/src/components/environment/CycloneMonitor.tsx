import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Map as MapLibreMap, NavigationControl, GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { fetchCyclones } from '../../services/api';
import { useHazard } from '../../context/HazardContext';
import { Wind, Info, Loader2, RefreshCw } from 'lucide-react';

const BASINS = ['All', 'Bay of Bengal', 'Arabian Sea', 'Indian Ocean', 'Pacific Ocean', 'Atlantic Ocean'];

export const CycloneMonitor: React.FC = () => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const loadedRef = useRef(false);

  const { setSelectedEvent } = useHazard();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBasin, setSelectedBasin] = useState<string>('All');
  const [selectedStorm, setSelectedStorm] = useState<any>(null);

  const loadCyclones = async () => {
    setLoading(true);
    try {
      const res = await fetchCyclones();
      setData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCyclones();
  }, []);

  const trackedStorms: any[] = useMemo(() => {
    const list = data?.eonet_tracked_storms || [];
    return selectedBasin === 'All' ? list : list.filter((s: any) => s.basin === selectedBasin);
  }, [data, selectedBasin]);

  const dbStorms: any[] = useMemo(() => {
    const list = data?.db_storm_events || [];
    return selectedBasin === 'All' ? list : list.filter((s: any) => s.basin === selectedBasin);
  }, [data, selectedBasin]);

  const tracksGeoJSON = useMemo(() => {
    const lineFeatures: any[] = [];
    const pointFeatures: any[] = [];
    trackedStorms.forEach((s) => {
      if (s.track && s.track.length >= 2) {
        lineFeatures.push({
          type: 'Feature',
          properties: { id: s.id, title: s.title, basin: s.basin },
          geometry: { type: 'LineString', coordinates: s.track.map((pt: any) => [pt.lon, pt.lat]) },
        });
      }
      pointFeatures.push({
        type: 'Feature',
        properties: { id: s.id, title: s.title, basin: s.basin, status: s.status, wind_kt: s.max_wind_kt || 0 },
        geometry: { type: 'Point', coordinates: [s.latest_lon, s.latest_lat] },
      });
    });
    return { lines: { type: 'FeatureCollection', features: lineFeatures }, points: { type: 'FeatureCollection', features: pointFeatures } };
  }, [trackedStorms]);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: {
        version: 8,
        sources: {
          dark: { type: 'raster', tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'], tileSize: 256 },
        },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#030814' } },
          { id: 'dark-tiles', type: 'raster', source: 'dark', paint: { 'raster-opacity': 0.85 } },
        ],
      },
      center: [82, 14],
      zoom: 2.0,
      attributionControl: false,
    });
    map.addControl(new NavigationControl(), 'top-right');
    map.on('load', () => {
      loadedRef.current = true;
      map.addSource('storm-lines', { type: 'geojson', data: tracksGeoJSON.lines as any });
      map.addLayer({
        id: 'storm-lines-layer',
        type: 'line',
        source: 'storm-lines',
        paint: { 'line-color': '#a855f7', 'line-width': 2.2, 'line-dasharray': [2, 1.5] },
      });
      map.addSource('storm-pts', { type: 'geojson', data: tracksGeoJSON.points as any });
      map.addLayer({
        id: 'storm-pts-layer',
        type: 'circle',
        source: 'storm-pts',
        paint: { 'circle-radius': 7, 'circle-color': '#c084fc', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 },
      });
      map.addLayer({
        id: 'storm-labels',
        type: 'symbol',
        source: 'storm-pts',
        layout: { 'text-field': ['get', 'title'], 'text-size': 10, 'text-offset': [0, 1.3] },
        paint: { 'text-color': '#e9d5ff', 'text-halo-color': '#020617', 'text-halo-width': 1.2 },
      });
    });
    mapRef.current = map;
    return () => {
      loadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    (map.getSource('storm-lines') as GeoJSONSource | undefined)?.setData(tracksGeoJSON.lines as any);
    (map.getSource('storm-pts') as GeoJSONSource | undefined)?.setData(tracksGeoJSON.points as any);
  }, [tracksGeoJSON]);

  const focusStorm = (st: any) => {
    setSelectedStorm(st);
    mapRef.current?.flyTo({ center: [st.latest_lon, st.latest_lat], zoom: 4.5, duration: 900 });
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <Wind size={20} className="text-purple-400" />
            <span>CYCLONE & TROPICAL STORM MONITOR</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Official storm bulletins & observed historical/active tracks (NASA EONET v3, GDACS, NOAA NHC)
          </p>
        </div>
        <button
          onClick={loadCyclones}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg bg-purple-600/25 border border-purple-400/50 text-xs font-mono text-purple-200 flex items-center space-x-1"
        >
          {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          <span>Refresh Feeds</span>
        </button>
      </div>

      {/* Basin Filter */}
      <div className="flex flex-wrap gap-1.5">
        {BASINS.map((b) => (
          <button
            key={b}
            onClick={() => setSelectedBasin(b)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono border ${
              selectedBasin === b
                ? 'bg-purple-500/25 border-purple-400 text-purple-200 font-bold'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {b}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-xl overflow-hidden border border-purple-500/25 h-[480px] bg-slate-950 relative">
          <div ref={mapContainerRef} className="w-full h-full" />
          <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-slate-950/90 border border-purple-500/30 text-[11px] font-mono text-purple-200">
            Observed Tracks: {trackedStorms.length} | Active Bulletins: {dbStorms.length} | NHC Active: {data?.nhc_active_storms?.length || 0}
          </div>
        </div>

        <div className="lg:col-span-4 glass-panel rounded-xl p-4 border border-purple-500/25 space-y-3 max-h-[480px] overflow-y-auto">
          <div className="text-xs font-mono font-bold text-purple-300">TRACKED CYCLONES & STORMS</div>
          {trackedStorms.length === 0 ? (
            <div className="text-xs font-mono text-slate-400">No tracked EONET storms in {selectedBasin}.</div>
          ) : (
            trackedStorms.map((s) => (
              <button
                key={s.id}
                onClick={() => focusStorm(s)}
                className={`w-full text-left p-3 rounded-xl border transition-colors ${
                  selectedStorm?.id === s.id
                    ? 'bg-purple-950/50 border-purple-400'
                    : 'bg-slate-900/70 border-slate-800 hover:bg-slate-800/80'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-purple-300 font-bold">{s.basin}</span>
                  <span className={s.status === 'Active' ? 'text-emerald-400 font-bold' : 'text-slate-400'}>{s.status}</span>
                </div>
                <div className="text-xs font-semibold text-white mt-1">{s.title}</div>
                <div className="text-[10px] font-mono text-slate-400 mt-1">
                  Positions: {s.track?.length || 1} pts • {s.latest_lat.toFixed(2)}°, {s.latest_lon.toFixed(2)}°
                  {s.max_wind_kt ? ` • Max ${s.max_wind_kt} kt` : ''}
                </div>
              </button>
            ))
          )}

          <div className="pt-3 border-t border-slate-800 text-xs font-mono font-bold text-cyan-300">
            GDACS & SYNOPTIC STORM ALERTS ({dbStorms.length})
          </div>
          {dbStorms.slice(0, 12).map((ev) => (
            <button
              key={ev.event_id}
              onClick={() => setSelectedEvent(ev)}
              className="w-full text-left p-2.5 rounded-lg bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 text-xs font-mono"
            >
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>{ev.basin} • {ev.source}</span>
                <span className="text-amber-300 font-bold">{ev.magnitude_or_value} {ev.unit}</span>
              </div>
              <div className="text-slate-200 truncate mt-0.5">{ev.title}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-2 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] font-mono text-slate-400 flex items-center space-x-2">
        <Info size={14} className="text-purple-400 shrink-0" />
        <span>
          <strong>Data Integrity:</strong> Tracks reflect genuine NASA EONET chronological geometry coordinates and GDACS/NHC official advisories; no synthetic storm tracks are generated.
        </span>
      </div>
    </div>
  );
};
