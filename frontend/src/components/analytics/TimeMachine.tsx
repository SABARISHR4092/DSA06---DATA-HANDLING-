import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Map as MapLibreMap, NavigationControl, GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';
import { fetchHistoricalEvents, compareWeatherPeriods } from '../../services/api';
import { History, Play, Pause, SkipBack, SkipForward, GitCompare, Info, Loader2 } from 'lucide-react';

export const TimeMachine: React.FC = () => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const loadedRef = useRef(false);

  const { selectedCity, setSelectedEvent } = useHazard();

  const [startDate, setStartDate] = useState('2026-11-01');
  const [endDate, setEndDate] = useState('2026-12-04');
  const [minMag, setMinMag] = useState(4.5);
  const [hazardFilter, setHazardFilter] = useState<string>('');
  const [histData, setHistData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const [stepIdx, setStepIdx] = useState(100);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  // Two-Period Climate/Weather Comparison
  const [startA, setStartA] = useState('2024-11-01');
  const [endA, setEndA] = useState('2024-11-30');
  const [startB, setStartB] = useState('2025-11-01');
  const [endB, setEndB] = useState('2025-11-30');
  const [compData, setCompData] = useState<any>(null);
  const [compLoading, setCompLoading] = useState(false);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await fetchHistoricalEvents(startDate, endDate, hazardFilter || undefined, minMag);
      setHistData(res);
      setStepIdx(100);
      setPlaying(false);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const loadPeriodComparison = async () => {
    setCompLoading(true);
    try {
      const res = await compareWeatherPeriods(selectedCity.latitude, selectedCity.longitude, startA, endA, startB, endB);
      setCompData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setCompLoading(false);
    }
  };

  useEffect(() => {
    loadPeriodComparison();
  }, [selectedCity.latitude, selectedCity.longitude]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setStepIdx((prev) => {
        const next = prev + speed;
        if (next >= 100) {
          setPlaying(false);
          return 100;
        }
        return next;
      });
    }, 150);
    return () => clearInterval(t);
  }, [playing, speed]);

  const allEvents: any[] = histData?.events || [];
  const cutoffIndex = Math.max(0, Math.round((stepIdx / 100) * allEvents.length));
  const visibleEvents = useMemo(() => allEvents.slice(0, cutoffIndex), [allEvents, cutoffIndex]);
  const currentTimestamp = visibleEvents.length > 0 ? visibleEvents[visibleEvents.length - 1].timestamp_utc : startDate;

  const eventsGeoJSON = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: visibleEvents.map((ev) => ({
        type: 'Feature' as const,
        properties: { ...ev },
        geometry: { type: 'Point' as const, coordinates: [ev.lon, ev.lat] },
      })),
    }),
    [visibleEvents]
  );

  useEffect(() => {
    if (!mapContainerRef.current) return;
    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: {
        version: 8,
        sources: { dark: { type: 'raster', tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'], tileSize: 256 } },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#030814' } },
          { id: 'dark-tiles', type: 'raster', source: 'dark', paint: { 'raster-opacity': 0.85 } },
        ],
      },
      center: [25, 15],
      zoom: 1.55,
      attributionControl: false,
    });
    map.addControl(new NavigationControl(), 'top-right');
    map.on('load', () => {
      loadedRef.current = true;
      map.addSource('tm-events', { type: 'geojson', data: eventsGeoJSON as any });
      map.addLayer({
        id: 'tm-circles',
        type: 'circle',
        source: 'tm-events',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'severity_score'], 0, 4, 60, 7, 100, 13],
          'circle-color': [
            'match',
            ['get', 'severity_level'],
            'extreme', '#ef4444',
            'high', '#f97316',
            'moderate', '#eab308',
            '#22d3ee',
          ],
          'circle-opacity': 0.85,
          'circle-stroke-color': '#020617',
          'circle-stroke-width': 1,
        },
      });
      map.on('click', 'tm-circles', (e) => {
        const props = e.features?.[0]?.properties as any;
        if (props) setSelectedEvent(props);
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
    (map.getSource('tm-events') as GeoJSONSource | undefined)?.setData(eventsGeoJSON as any);
  }, [eventsGeoJSON]);

  const dailyA: any[] = compData?.period_a?.daily || [];
  const dailyB: any[] = compData?.period_b?.daily || [];
  const dayIndexes = Array.from({ length: Math.max(dailyA.length, dailyB.length) }, (_, i) => `Day ${i + 1}`);

  const compRainOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    legend: { data: [`Period A (${startA})`, `Period B (${startB})`], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    grid: { left: '3%', right: '3%', bottom: '5%', top: '18%', containLabel: true },
    xAxis: { type: 'category', data: dayIndexes, axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: 'mm/day', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: `Period A (${startA})`, type: 'bar', data: dailyA.map((d) => d.precipitation_sum_mm ?? 0), itemStyle: { color: '#38bdf8' } },
      { name: `Period B (${startB})`, type: 'bar', data: dailyB.map((d) => d.precipitation_sum_mm ?? 0), itemStyle: { color: '#f97316' } },
    ],
  };

  return (
    <div className="space-y-5">
      {/* Header & Query Controls */}
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <History size={20} className="text-cyan-400" />
            <span>EARTHWATCH TIME MACHINE — HISTORICAL EARTH EXPLORER</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Replay historical hazards (USGS FDSN Seismic Catalog + Local Archive) & compare historical ERA5 weather periods
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white" />
          <span className="text-slate-500">to</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white" />
          <select value={hazardFilter} onChange={(e) => setHazardFilter(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200">
            <option value="">All Available Types</option>
            <option value="earthquake">Earthquakes (USGS Archive)</option>
            <option value="wildfire">Wildfires</option>
            <option value="cyclone">Cyclones</option>
            <option value="flood">Floods</option>
          </select>
          <select value={minMag} onChange={(e) => setMinMag(Number(e.target.value))} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200">
            <option value={2.5}>M ≥ 2.5</option>
            <option value={4.5}>M ≥ 4.5</option>
            <option value={5.5}>M ≥ 5.5</option>
            <option value={6.5}>M ≥ 6.5</option>
          </select>
          <button onClick={loadHistory} disabled={loading} className="px-3 py-1 rounded bg-cyan-600/30 border border-cyan-400/50 text-cyan-200 font-bold">
            {loading ? 'Loading...' : 'Load Timeline'}
          </button>
        </div>
      </div>

      {/* Coverage Transparency Banner */}
      <div className="px-4 py-2 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] font-mono text-slate-400 flex items-center space-x-2">
        <Info size={14} className="text-cyan-400 shrink-0" />
        <span>
          <strong>Historical Coverage:</strong> {histData?.coverage?.usgs_fdsn_archive || 'USGS FDSN (1900–present)'} |{' '}
          Local DB: {histData?.coverage?.local_sqlite_archive || '--'}. {histData?.coverage?.honesty_note}
        </span>
      </div>

      {/* Replay Map + Scrubber */}
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 space-y-3">
        <div className="relative h-[430px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
          <div ref={mapContainerRef} className="w-full h-full" />
          <div className="absolute top-3 left-3 px-3 py-1.5 rounded-lg bg-slate-950/90 border border-cyan-500/30 text-xs font-mono text-cyan-300">
            Showing {visibleEvents.length} / {allEvents.length} historical events • Replay Cursor: {String(currentTimestamp).slice(0, 19).replace('T', ' ')}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center space-x-2">
            <button onClick={() => setStepIdx((s) => Math.max(0, s - 5))} className="p-1.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
              <SkipBack size={14} />
            </button>
            <button
              onClick={() => {
                if (stepIdx >= 100) setStepIdx(0);
                setPlaying((p) => !p);
              }}
              className="px-3 py-1.5 rounded bg-cyan-600/30 border border-cyan-400/50 text-cyan-200 flex items-center space-x-1"
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
              <span>{playing ? 'Pause' : 'Play Replay'}</span>
            </button>
            <button onClick={() => setStepIdx((s) => Math.min(100, s + 5))} className="p-1.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
              <SkipForward size={14} />
            </button>
          </div>

          <input
            type="range"
            min="0"
            max="100"
            value={stepIdx}
            onChange={(e) => {
              setPlaying(false);
              setStepIdx(Number(e.target.value));
            }}
            className="flex-1 min-w-[200px] h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
          />

          <div className="flex items-center space-x-1">
            {[1, 2, 5].map((spd) => (
              <button
                key={spd}
                onClick={() => setSpeed(spd)}
                className={`px-2 py-1 rounded ${speed === spd ? 'bg-cyan-500 text-black font-bold' : 'bg-slate-800 text-slate-400'}`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Two-Period Historical Weather Comparison */}
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-mono font-bold text-cyan-300 flex items-center space-x-2">
              <GitCompare size={16} />
              <span>TWO-PERIOD ERA5 COMPARISON — {selectedCity.name.toUpperCase()}</span>
            </h3>
            <p className="text-[11px] font-mono text-slate-400">
              Compare rainfall & temperature between any two historical periods (Open-Meteo ERA5 Reanalysis)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-sky-300">Period A:</span>
            <input type="date" value={startA} onChange={(e) => setStartA(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white" />
            <input type="date" value={endA} onChange={(e) => setEndA(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white" />
            <span className="text-orange-300 ml-2">Period B:</span>
            <input type="date" value={startB} onChange={(e) => setStartB(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white" />
            <input type="date" value={endB} onChange={(e) => setEndB(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white" />
            <button onClick={loadPeriodComparison} disabled={compLoading} className="px-3 py-1 rounded bg-cyan-600/30 border border-cyan-400/50 text-cyan-200 font-bold">
              {compLoading ? <Loader2 size={13} className="animate-spin inline" /> : 'Compare'}
            </button>
          </div>
        </div>

        {compData && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-4 space-y-2 text-xs font-mono">
              <div className="p-3 rounded-lg bg-slate-900/70 border border-sky-500/30">
                <div className="text-sky-300 font-bold">PERIOD A ({startA} → {endA})</div>
                <div className="text-slate-300 mt-1">
                  Total Rain: <strong>{compData.period_a.summary.total_precip_mm} mm</strong> ({compData.period_a.summary.rainy_days} rainy days)
                </div>
                <div className="text-slate-400">Mean Temp: {compData.period_a.summary.mean_temp_c ?? '--'}°C</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-900/70 border border-orange-500/30">
                <div className="text-orange-300 font-bold">PERIOD B ({startB} → {endB})</div>
                <div className="text-slate-300 mt-1">
                  Total Rain: <strong>{compData.period_b.summary.total_precip_mm} mm</strong> ({compData.period_b.summary.rainy_days} rainy days)
                </div>
                <div className="text-slate-400">Mean Temp: {compData.period_b.summary.mean_temp_c ?? '--'}°C</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-900/70 border border-cyan-500/30">
                <div className="text-cyan-300 font-bold">DELTA (B - A)</div>
                <div className="text-white mt-1">
                  Rainfall Delta: {compData.deltas.precip_diff_mm >= 0 ? '+' : ''}
                  {compData.deltas.precip_diff_mm} mm
                </div>
                <div className="text-slate-300">
                  Temp Delta: {compData.deltas.mean_temp_diff_c !== null ? `${compData.deltas.mean_temp_diff_c >= 0 ? '+' : ''}${compData.deltas.mean_temp_diff_c}°C` : '--'}
                </div>
              </div>
            </div>
            <div className="lg:col-span-8 h-64">
              <ReactECharts option={compRainOption} notMerge style={{ height: '100%', width: '100%' }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
