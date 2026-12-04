import React, { useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { fetchSatelliteLayers } from '../../services/api';
import { Satellite, Info, Calendar, SplitSquareHorizontal } from 'lucide-react';

export const SatelliteIntel: React.FC = () => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const compareMapRef = useRef<MapLibreMap | null>(null);
  const compareContainerRef = useRef<HTMLDivElement>(null);

  const [catalog, setCatalog] = useState<any>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string>('MODIS_Terra_CorrectedReflectance_TrueColor');
  const [dateA, setDateA] = useState<string>('');
  const [dateB, setDateB] = useState<string>('');
  const [compareMode, setCompareMode] = useState<boolean>(false);

  useEffect(() => {
    fetchSatelliteLayers()
      .then((res) => {
        setCatalog(res);
        setDateA(res.default_date);
        const dt = new Date(res.default_date);
        dt.setDate(dt.getDate() - 30);
        setDateB(dt.toISOString().slice(0, 10));
      })
      .catch(console.error);
  }, []);

  const activeLayer = (catalog?.layers || []).find((l: any) => l.id === selectedLayerId);

  const buildGibsStyle = (layer: any, dateStr: string): any => {
    const tileUrl = layer.tile_url_template.replace('{date}', dateStr);
    return {
      version: 8,
      sources: {
        base: { type: 'raster', tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'], tileSize: 256 },
        gibs: { type: 'raster', tiles: [tileUrl], tileSize: 256, maxzoom: layer.max_zoom || 8 },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#020617' } },
        { id: 'base-layer', type: 'raster', source: 'base', paint: { 'raster-opacity': 0.5 } },
        { id: 'gibs-layer', type: 'raster', source: 'gibs', paint: { 'raster-opacity': 0.92 } },
      ],
    };
  };

  useEffect(() => {
    if (!mapContainerRef.current || !activeLayer || !dateA) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }
    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: buildGibsStyle(activeLayer, dateA),
      center: [78, 18],
      zoom: 3.0,
      maxZoom: 9,
      attributionControl: false,
    });
    map.addControl(new NavigationControl(), 'top-right');
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [activeLayer?.id, dateA]);

  useEffect(() => {
    if (!compareMode || !compareContainerRef.current || !activeLayer || !dateB) return;
    if (compareMapRef.current) {
      compareMapRef.current.remove();
      compareMapRef.current = null;
    }
    const mapB = new MapLibreMap({
      container: compareContainerRef.current,
      style: buildGibsStyle(activeLayer, dateB),
      center: mapRef.current ? [mapRef.current.getCenter().lng, mapRef.current.getCenter().lat] : [78, 18],
      zoom: mapRef.current ? mapRef.current.getZoom() : 3.0,
      maxZoom: 9,
      attributionControl: false,
    });
    compareMapRef.current = mapB;
    return () => {
      mapB.remove();
      compareMapRef.current = null;
    };
  }, [compareMode, activeLayer?.id, dateB]);

  return (
    <div className="space-y-4">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <Satellite size={20} className="text-cyan-400" />
            <span>SATELLITE INTELLIGENCE (NASA GIBS)</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Authentic NASA EOSDIS GIBS daily satellite tiles: True Color, Fires, GPM Precipitation, Aerosol, NDVI & SST
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <label className="flex items-center space-x-1.5 text-slate-300">
            <Calendar size={14} className="text-cyan-400" />
            <span>Primary Date:</span>
            <input
              type="date"
              value={dateA}
              onChange={(e) => setDateA(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white"
            />
          </label>

          <button
            onClick={() => setCompareMode((c) => !c)}
            className={`px-3 py-1.5 rounded-lg border flex items-center space-x-1.5 ${
              compareMode ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-bold' : 'bg-slate-900 border-slate-800 text-slate-300'
            }`}
          >
            <SplitSquareHorizontal size={14} />
            <span>Before / After Compare</span>
          </button>

          {compareMode && (
            <label className="flex items-center space-x-1.5 text-slate-300">
              <span>Compare Date:</span>
              <input
                type="date"
                value={dateB}
                onChange={(e) => setDateB(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white"
              />
            </label>
          )}
        </div>
      </div>

      {/* Satellite Product Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {(catalog?.layers || []).map((l: any) => (
          <button
            key={l.id}
            onClick={() => setSelectedLayerId(l.id)}
            className={`p-3 rounded-xl border text-left transition-all ${
              selectedLayerId === l.id
                ? 'bg-cyan-950/60 border-cyan-400 text-white'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <div className="text-[10px] font-mono text-cyan-400 uppercase">{l.category}</div>
            <div className="text-xs font-semibold mt-0.5">{l.name}</div>
          </button>
        ))}
      </div>

      {activeLayer && (
        <div className="px-4 py-2 rounded-lg bg-slate-900/60 border border-slate-800 text-xs font-mono text-slate-300">
          {activeLayer.description}
        </div>
      )}

      {/* Map Viewport(s) */}
      <div className={`grid ${compareMode ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'} gap-4`}>
        <div className="relative rounded-xl overflow-hidden border border-cyan-500/25 h-[520px] bg-slate-950">
          <div ref={mapContainerRef} className="w-full h-full" />
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-slate-950/90 border border-cyan-500/30 text-xs font-mono text-cyan-300">
            PRIMARY: {dateA}
          </div>
        </div>
        {compareMode && (
          <div className="relative rounded-xl overflow-hidden border border-amber-500/25 h-[520px] bg-slate-950">
            <div ref={compareContainerRef} className="w-full h-full" />
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-slate-950/90 border border-amber-500/30 text-xs font-mono text-amber-300">
              HISTORICAL COMPARE: {dateB}
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-2 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] font-mono text-slate-400 flex items-center space-x-2">
        <Info size={14} className="text-cyan-400 shrink-0" />
        <span>
          <strong>Source:</strong> NASA Earthdata Global Imagery Browse Services (GIBS). Imagery availability depends on satellite overpass coverage and selected product date.
        </span>
      </div>
    </div>
  );
};
