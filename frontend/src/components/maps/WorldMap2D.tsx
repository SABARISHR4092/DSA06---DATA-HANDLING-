import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import {
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  GeoJSONSource,
  StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { feature } from 'topojson-client';
import countries50m from 'world-atlas/countries-50m.json';
import { useHazard } from '../../context/HazardContext';
import {
  ISO_NUMERIC_MAP,
  CONTINENT_VIEWPORTS,
  MAJOR_OCEANS_GEOJSON,
  MAJOR_REFERENCE_CITIES,
  computeFeatureBBox,
  computeFeatureCenter,
} from '../../utils/geoLookup';
import {
  searchGeoLocations,
  fetchAdminBoundaries,
  fetchCurrentWeather,
  fetchLocationContext,
} from '../../services/api';
import { GeoBreadcrumb, GeoLocationSelection, HazardEvent } from '../../types';
import {
  Search,
  MapPin,
  Layers,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  RotateCcw,
  ChevronRight,
  CloudRain,
  Thermometer,
  Wind,
  AlertTriangle,
  Info,
  ExternalLink,
  Loader2,
} from 'lucide-react';

interface SelectionPanelData {
  level: 'world' | 'continent' | 'country' | 'state' | 'district' | 'city';
  title: string;
  subtitle?: string;
  iso3?: string;
  iso2?: string;
  lat: number;
  lon: number;
  bbox?: [number, number, number, number] | null;
  weather?: any;
  weatherLoading?: boolean;
  weatherError?: string;
  hazardCount: number;
  localHazards: HazardEvent[];
}

export const WorldMap2D: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapReadyRef = useRef(false);

  const { events, setSelectedEvent, selectCityAndOpenWeather } = useHazard();

  const [mapTheme, setMapTheme] = useState<'dark' | 'light'>('dark');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lon: number }>({ lat: 13.08, lon: 80.27 });
  const [breadcrumb, setBreadcrumb] = useState<GeoBreadcrumb>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeoLocationSelection[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [boundaryStatus, setBoundaryStatus] = useState<string | null>(null);
  const [admLoading, setAdmLoading] = useState(false);

  const [adm1Geojson, setAdm1Geojson] = useState<any>(null);
  const [adm2Geojson, setAdm2Geojson] = useState<any>(null);
  const [selectedCountryId, setSelectedCountryId] = useState<string | number | null>(null);
  const [selectedAdm1Name, setSelectedAdm1Name] = useState<string | null>(null);
  const [selectedAdm2Name, setSelectedAdm2Name] = useState<string | null>(null);

  const [visibleLayers, setVisibleLayers] = useState({
    countries: true,
    adm1: true,
    adm2: true,
    hazards: true,
    cities: true,
    oceans: true,
  });

  const [selectionInfo, setSelectionInfo] = useState<SelectionPanelData | null>(null);

  // Convert Natural Earth 50m TopoJSON to enriched GeoJSON FeatureCollection once
  const countriesGeoJSON = useMemo(() => {
    const topo: any = countries50m;
    const fc: any = feature(topo, topo.objects.countries);
    const enrichedFeatures = (fc.features || []).map((f: any, idx: number) => {
      const idStr = String(f.id ?? '').padStart(3, '0');
      const meta = ISO_NUMERIC_MAP[idStr];
      const name = f.properties?.name || `Territory ${idStr}`;
      return {
        ...f,
        id: f.id ?? idx,
        properties: {
          ...f.properties,
          name,
          numericId: idStr,
          iso3: meta?.iso3 || '',
          iso2: meta?.iso2 || '',
          continent: meta?.continent || 'Global',
        },
      };
    });
    return { type: 'FeatureCollection' as const, features: enrichedFeatures };
  }, []);

  const citiesGeoJSON = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: MAJOR_REFERENCE_CITIES.map((c, idx) => ({
        type: 'Feature' as const,
        id: idx,
        properties: { ...c },
        geometry: { type: 'Point' as const, coordinates: [c.longitude, c.latitude] },
      })),
    }),
    []
  );

  const hazardsGeoJSON = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: events.map((ev) => ({
        type: 'Feature' as const,
        properties: {
          event_id: ev.event_id,
          hazard_type: ev.hazard_type,
          title: ev.title,
          severity_score: ev.severity_score,
          severity_level: ev.severity_level,
          magnitude_or_value: ev.magnitude_or_value,
          unit: ev.unit,
          source: ev.source,
        },
        geometry: { type: 'Point' as const, coordinates: [ev.lon, ev.lat] },
      })),
    }),
    [events]
  );

  const countHazardsInBBox = useCallback(
    (bbox: [number, number, number, number] | null, centerLat?: number, centerLon?: number) => {
      if (bbox) {
        const [minLon, minLat, maxLon, maxLat] = bbox;
        const matched = events.filter(
          (e) => e.lon >= minLon && e.lon <= maxLon && e.lat >= minLat && e.lat <= maxLat
        );
        return matched;
      }
      if (centerLat !== undefined && centerLon !== undefined) {
        return events.filter(
          (e) => Math.abs(e.lat - centerLat) <= 3.0 && Math.abs(e.lon - centerLon) <= 3.0
        );
      }
      return [];
    },
    [events]
  );

  const loadWeatherForSelection = useCallback(
    async (base: SelectionPanelData) => {
      setSelectionInfo({ ...base, weatherLoading: true, weatherError: undefined });
      try {
        const wx = await fetchCurrentWeather(base.lat, base.lon);
        setSelectionInfo((prev) =>
          prev && prev.title === base.title
            ? { ...prev, weather: wx, weatherLoading: false }
            : prev
        );
      } catch (err: any) {
        setSelectionInfo((prev) =>
          prev && prev.title === base.title
            ? { ...prev, weatherLoading: false, weatherError: err?.message || 'Weather unavailable' }
            : prev
        );
      }
    },
    []
  );

  const handleSelectCountry = useCallback(
    async (props: any, geometry: any) => {
      const name = props.name;
      const iso3 = props.iso3 || name;
      const iso2 = props.iso2 || '';
      const continent = props.continent || 'Global';
      const bbox = computeFeatureBBox(geometry);
      const [cLon, cLat] = computeFeatureCenter(geometry);

      setSelectedCountryId(props.numericId || name);
      setSelectedAdm1Name(null);
      setSelectedAdm2Name(null);
      setAdm2Geojson(null);
      setBreadcrumb({ continent, country: name, countryIso3: iso3 });

      if (bbox && mapRef.current) {
        mapRef.current.fitBounds(
          [
            [Math.max(-179, bbox[0]), Math.max(-85, bbox[1])],
            [Math.min(179, bbox[2]), Math.min(85, bbox[3])],
          ],
          { padding: 40, duration: 900, maxZoom: 6.5 }
        );
      }

      const matched = countHazardsInBBox(bbox, cLat, cLon);
      loadWeatherForSelection({
        level: 'country',
        title: name,
        subtitle: `${continent}${iso3 ? ` • ISO3: ${iso3}` : ''}${iso2 ? ` / ${iso2}` : ''}`,
        iso3,
        iso2,
        lat: cLat,
        lon: cLon,
        bbox,
        hazardCount: matched.length,
        localHazards: matched.slice(0, 8),
      });

      // Load real ADM1 State/Province polygons
      setAdmLoading(true);
      setBoundaryStatus(null);
      try {
        const res = await fetchAdminBoundaries(iso3, 'ADM1');
        if (res.available && res.geojson) {
          setAdm1Geojson(res.geojson);
          setBoundaryStatus(`Loaded ${res.geojson.features?.length || 0} State/Province (ADM1) boundaries from ${res.source}`);
        } else {
          setAdm1Geojson(null);
          setBoundaryStatus(res.reason || `ADM1 boundaries unavailable for ${name}.`);
        }
      } catch {
        setAdm1Geojson(null);
        setBoundaryStatus(`Failed to load ADM1 boundaries for ${name}.`);
      } finally {
        setAdmLoading(false);
      }
    },
    [countHazardsInBBox, loadWeatherForSelection]
  );

  const handleSelectAdm1 = useCallback(
    async (props: any, geometry: any) => {
      const stateName = props.shapeName || 'Province/State';
      const iso3 = props.shapeGroup || breadcrumb.countryIso3 || '';
      const bbox = computeFeatureBBox(geometry);
      const [cLon, cLat] = [props.centroid_lon ?? computeFeatureCenter(geometry)[0], props.centroid_lat ?? computeFeatureCenter(geometry)[1]];

      setSelectedAdm1Name(stateName);
      setSelectedAdm2Name(null);
      setBreadcrumb((prev) => ({ ...prev, state: stateName, district: undefined, city: undefined }));

      if (bbox && mapRef.current) {
        mapRef.current.fitBounds(
          [
            [bbox[0], bbox[1]],
            [bbox[2], bbox[3]],
          ],
          { padding: 45, duration: 850, maxZoom: 8.5 }
        );
      }

      const matched = countHazardsInBBox(bbox, cLat, cLon);
      loadWeatherForSelection({
        level: 'state',
        title: stateName,
        subtitle: `State / Province • ${breadcrumb.country || iso3}`,
        iso3,
        lat: cLat,
        lon: cLon,
        bbox,
        hazardCount: matched.length,
        localHazards: matched.slice(0, 8),
      });

      if (iso3) {
        setAdmLoading(true);
        try {
          const res = await fetchAdminBoundaries(iso3, 'ADM2');
          if (res.available && res.geojson) {
            // Filter ADM2 features roughly within the state bbox for clean rendering if huge
            const allFeats = res.geojson.features || [];
            const filtered = bbox
              ? allFeats.filter((f: any) => {
                  const lon = f.properties?.centroid_lon;
                  const lat = f.properties?.centroid_lat;
                  if (lon === undefined || lat === undefined) return true;
                  return lon >= bbox[0] - 0.5 && lon <= bbox[2] + 0.5 && lat >= bbox[1] - 0.5 && lat <= bbox[3] + 0.5;
                })
              : allFeats;
            setAdm2Geojson({ type: 'FeatureCollection', features: filtered.length > 0 ? filtered : allFeats.slice(0, 250) });
            setBoundaryStatus(`Loaded ${filtered.length || allFeats.length} District/County (ADM2) boundaries from ${res.source}`);
          } else {
            setAdm2Geojson(null);
            setBoundaryStatus(res.reason || `Detailed ADM2 district boundaries unavailable for ${iso3}.`);
          }
        } catch {
          setAdm2Geojson(null);
        } finally {
          setAdmLoading(false);
        }
      }
    },
    [breadcrumb.country, breadcrumb.countryIso3, countHazardsInBBox, loadWeatherForSelection]
  );

  const handleSelectAdm2 = useCallback(
    (props: any, geometry: any) => {
      const distName = props.shapeName || 'District/County';
      const bbox = computeFeatureBBox(geometry);
      const [cLon, cLat] = [props.centroid_lon ?? computeFeatureCenter(geometry)[0], props.centroid_lat ?? computeFeatureCenter(geometry)[1]];

      setSelectedAdm2Name(distName);
      setBreadcrumb((prev) => ({ ...prev, district: distName, city: undefined }));

      if (bbox && mapRef.current) {
        mapRef.current.fitBounds(
          [
            [bbox[0], bbox[1]],
            [bbox[2], bbox[3]],
          ],
          { padding: 50, duration: 800, maxZoom: 10.5 }
        );
      }

      const matched = countHazardsInBBox(bbox, cLat, cLon);
      loadWeatherForSelection({
        level: 'district',
        title: distName,
        subtitle: `District / County • ${breadcrumb.state || ''} ${breadcrumb.country || ''}`.trim(),
        lat: cLat,
        lon: cLon,
        bbox,
        hazardCount: matched.length,
        localHazards: matched.slice(0, 8),
      });
    },
    [breadcrumb.country, breadcrumb.state, countHazardsInBBox, loadWeatherForSelection]
  );

  // Build MapLibre style object
  const buildMapStyle = useCallback(
    (theme: 'dark' | 'light'): StyleSpecification => {
      const tileUrl =
        theme === 'dark'
          ? 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'
          : 'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png';
      return {
        version: 8,
        sources: {
          basemap: {
            type: 'raster',
            tiles: [tileUrl],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors © CARTO | Boundaries: Natural Earth & geoBoundaries',
          },
        },
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': theme === 'dark' ? '#040914' : '#e2e8f0' },
          },
          {
            id: 'basemap-tiles',
            type: 'raster',
            source: 'basemap',
            paint: { 'raster-opacity': 0.85 },
          },
        ],
      };
    },
    []
  );

  // Initialize MapLibre GL JS Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: buildMapStyle(mapTheme),
      center: [18, 18],
      zoom: 1.55,
      minZoom: 1.1,
      maxZoom: 16,
      attributionControl: false,
    });

    map.addControl(new NavigationControl({ showCompass: true }), 'top-right');
    map.addControl(new ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-right');

    map.on('mousemove', (e) => {
      setCursorCoords({ lat: Number(e.lngLat.lat.toFixed(4)), lon: Number(e.lngLat.lng.toFixed(4)) });
    });

    map.on('load', () => {
      mapReadyRef.current = true;

      // 1. Countries layer (Natural Earth 50m)
      map.addSource('countries-src', { type: 'geojson', data: countriesGeoJSON as any });
      map.addLayer({
        id: 'countries-fill',
        type: 'fill',
        source: 'countries-src',
        paint: {
          'fill-color': ['case', ['==', ['get', 'numericId'], selectedCountryId || ''], 'rgba(6, 182, 212, 0.25)', 'rgba(15, 23, 42, 0.14)'],
          'fill-opacity': 0.7,
        },
      });
      map.addLayer({
        id: 'countries-outline',
        type: 'line',
        source: 'countries-src',
        paint: {
          'line-color': ['case', ['==', ['get', 'numericId'], selectedCountryId || ''], '#22d3ee', 'rgba(56, 189, 248, 0.35)'],
          'line-width': ['case', ['==', ['get', 'numericId'], selectedCountryId || ''], 2.2, 0.9],
        },
      });
      map.addLayer({
        id: 'countries-label',
        type: 'symbol',
        source: 'countries-src',
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 10,
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': mapTheme === 'dark' ? '#94a3b8' : '#334155',
          'text-halo-color': mapTheme === 'dark' ? '#020617' : '#ffffff',
          'text-halo-width': 1.2,
        },
      });

      // 2. Ocean Labels
      map.addSource('oceans-src', { type: 'geojson', data: MAJOR_OCEANS_GEOJSON as any });
      map.addLayer({
        id: 'oceans-label',
        type: 'symbol',
        source: 'oceans-src',
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 11,
          'text-letter-spacing': 0.18,
        },
        paint: {
          'text-color': mapTheme === 'dark' ? 'rgba(56, 189, 248, 0.45)' : 'rgba(14, 116, 144, 0.6)',
          'text-halo-color': mapTheme === 'dark' ? '#020617' : '#f8fafc',
          'text-halo-width': 1,
        },
      });

      // 3. ADM1 (State / Province) Layer
      map.addSource('adm1-src', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'adm1-fill',
        type: 'fill',
        source: 'adm1-src',
        paint: {
          'fill-color': 'rgba(14, 165, 233, 0.14)',
          'fill-opacity': 0.65,
        },
      });
      map.addLayer({
        id: 'adm1-outline',
        type: 'line',
        source: 'adm1-src',
        paint: {
          'line-color': '#38bdf8',
          'line-width': 1.25,
        },
      });
      map.addLayer({
        id: 'adm1-label',
        type: 'symbol',
        source: 'adm1-src',
        layout: {
          'text-field': ['get', 'shapeName'],
          'text-size': 10,
        },
        paint: {
          'text-color': '#bae6fd',
          'text-halo-color': '#020617',
          'text-halo-width': 1.2,
        },
      });

      // 4. ADM2 (District / County) Layer
      map.addSource('adm2-src', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'adm2-fill',
        type: 'fill',
        source: 'adm2-src',
        paint: {
          'fill-color': 'rgba(168, 85, 247, 0.12)',
          'fill-opacity': 0.6,
        },
      });
      map.addLayer({
        id: 'adm2-outline',
        type: 'line',
        source: 'adm2-src',
        paint: {
          'line-color': '#c084fc',
          'line-width': 0.85,
        },
      });

      // 5. Reference Cities
      map.addSource('cities-src', { type: 'geojson', data: citiesGeoJSON as any });
      map.addLayer({
        id: 'cities-circle',
        type: 'circle',
        source: 'cities-src',
        paint: {
          'circle-radius': 4.5,
          'circle-color': '#22d3ee',
          'circle-stroke-color': '#020617',
          'circle-stroke-width': 1.5,
        },
      });
      map.addLayer({
        id: 'cities-label',
        type: 'symbol',
        source: 'cities-src',
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 10,
          'text-offset': [0, 1.1],
        },
        paint: {
          'text-color': mapTheme === 'dark' ? '#e2e8f0' : '#0f172a',
          'text-halo-color': mapTheme === 'dark' ? '#020617' : '#ffffff',
          'text-halo-width': 1.2,
        },
      });

      // 6. Active Hazards Layer
      map.addSource('hazards-src', { type: 'geojson', data: hazardsGeoJSON as any });
      map.addLayer({
        id: 'hazards-circle',
        type: 'circle',
        source: 'hazards-src',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'severity_score'], 0, 4, 50, 7, 100, 12],
          'circle-color': [
            'match',
            ['get', 'severity_level'],
            'extreme',
            '#ef4444',
            'high',
            '#f97316',
            'moderate',
            '#eab308',
            '#06b6d4',
          ],
          'circle-opacity': 0.85,
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 1,
        },
      });

      // Click handlers (priority: Hazard > City > ADM2 > ADM1 > Country)
      map.on('click', (ev) => {
        const hazardFeats = map.queryRenderedFeatures(ev.point, { layers: ['hazards-circle'] });
        if (hazardFeats.length > 0) {
          const id = hazardFeats[0].properties?.event_id;
          const found = events.find((e) => e.event_id === id);
          if (found) {
            setSelectedEvent(found);
            return;
          }
        }

        const cityFeats = map.queryRenderedFeatures(ev.point, { layers: ['cities-circle'] });
        if (cityFeats.length > 0) {
          const p = cityFeats[0].properties as any;
          selectCityAndOpenWeather({
            name: p.name,
            latitude: Number(p.latitude),
            longitude: Number(p.longitude),
            country: p.country,
            country_iso3: p.country_iso3,
            continent: p.continent,
            admin1: p.admin1,
            admin2: p.admin2,
          });
          return;
        }

        const adm2Feats = map.queryRenderedFeatures(ev.point, { layers: ['adm2-fill'] });
        if (adm2Feats.length > 0) {
          handleSelectAdm2(adm2Feats[0].properties, adm2Feats[0].geometry);
          return;
        }

        const adm1Feats = map.queryRenderedFeatures(ev.point, { layers: ['adm1-fill'] });
        if (adm1Feats.length > 0) {
          handleSelectAdm1(adm1Feats[0].properties, adm1Feats[0].geometry);
          return;
        }

        const countryFeats = map.queryRenderedFeatures(ev.point, { layers: ['countries-fill'] });
        if (countryFeats.length > 0) {
          handleSelectCountry(countryFeats[0].properties, countryFeats[0].geometry);
        }
      });

      ['countries-fill', 'adm1-fill', 'adm2-fill', 'cities-circle', 'hazards-circle'].forEach((layerId) => {
        map.on('mouseenter', layerId, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
        });
      });
    });

    mapRef.current = map;

    const onFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setTimeout(() => map.resize(), 150);
    };
    document.addEventListener('fullscreenchange', onFs);

    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      mapReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update hazards GeoJSON when events change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    const src = map.getSource('hazards-src') as GeoJSONSource | undefined;
    src?.setData(hazardsGeoJSON as any);
  }, [hazardsGeoJSON]);

  // Update ADM1 & ADM2 GeoJSON when loaded
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    const adm1Src = map.getSource('adm1-src') as GeoJSONSource | undefined;
    adm1Src?.setData(adm1Geojson || { type: 'FeatureCollection', features: [] });
  }, [adm1Geojson]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    const adm2Src = map.getSource('adm2-src') as GeoJSONSource | undefined;
    adm2Src?.setData(adm2Geojson || { type: 'FeatureCollection', features: [] });
  }, [adm2Geojson]);

  // Highlight selected country / ADM1 / ADM2
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    if (map.getLayer('countries-fill')) {
      map.setPaintProperty('countries-fill', 'fill-color', [
        'case',
        ['==', ['get', 'numericId'], selectedCountryId || ''],
        'rgba(6, 182, 212, 0.28)',
        'rgba(15, 23, 42, 0.14)',
      ]);
      map.setPaintProperty('countries-outline', 'line-color', [
        'case',
        ['==', ['get', 'numericId'], selectedCountryId || ''],
        '#22d3ee',
        'rgba(56, 189, 248, 0.35)',
      ]);
      map.setPaintProperty('countries-outline', 'line-width', [
        'case',
        ['==', ['get', 'numericId'], selectedCountryId || ''],
        2.3,
        0.9,
      ]);
    }
    if (map.getLayer('adm1-fill')) {
      map.setPaintProperty('adm1-fill', 'fill-color', [
        'case',
        ['==', ['get', 'shapeName'], selectedAdm1Name || ''],
        'rgba(34, 211, 238, 0.28)',
        'rgba(14, 165, 233, 0.12)',
      ]);
    }
    if (map.getLayer('adm2-fill')) {
      map.setPaintProperty('adm2-fill', 'fill-color', [
        'case',
        ['==', ['get', 'shapeName'], selectedAdm2Name || ''],
        'rgba(192, 132, 252, 0.34)',
        'rgba(168, 85, 247, 0.10)',
      ]);
    }
  }, [selectedCountryId, selectedAdm1Name, selectedAdm2Name]);

  // Update layer visibilities
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    const setVis = (id: string, show: boolean) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none');
    };
    setVis('countries-fill', visibleLayers.countries);
    setVis('countries-outline', visibleLayers.countries);
    setVis('countries-label', visibleLayers.countries);
    setVis('adm1-fill', visibleLayers.adm1);
    setVis('adm1-outline', visibleLayers.adm1);
    setVis('adm1-label', visibleLayers.adm1);
    setVis('adm2-fill', visibleLayers.adm2);
    setVis('adm2-outline', visibleLayers.adm2);
    setVis('hazards-circle', visibleLayers.hazards);
    setVis('cities-circle', visibleLayers.cities);
    setVis('cities-label', visibleLayers.cities);
    setVis('oceans-label', visibleLayers.oceans);
  }, [visibleLayers]);

  // Switch basemap theme (dark / light) cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    const src = map.getSource('basemap') as any;
    const tileUrl =
      mapTheme === 'dark'
        ? 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'
        : 'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png';
    if (src && src.setTiles) {
      src.setTiles([tileUrl]);
    }
    if (map.getLayer('background')) {
      map.setPaintProperty('background', 'background-color', mapTheme === 'dark' ? '#040914' : '#e2e8f0');
    }
    if (map.getLayer('countries-label')) {
      map.setPaintProperty('countries-label', 'text-color', mapTheme === 'dark' ? '#94a3b8' : '#334155');
      map.setPaintProperty('countries-label', 'text-halo-color', mapTheme === 'dark' ? '#020617' : '#ffffff');
    }
  }, [mapTheme]);

  // Live Geographic Search
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await searchGeoLocations(q, 10);
        setSearchResults(res.results || []);
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearchSelect = async (loc: GeoLocationSelection) => {
    setSearchQuery('');
    setSearchResults([]);
    setBreadcrumb({
      continent: loc.continent || 'Global',
      country: loc.country,
      countryIso3: loc.country_iso3,
      state: loc.admin1,
      district: loc.admin2,
      city: loc.name,
    });
    mapRef.current?.flyTo({ center: [loc.longitude, loc.latitude], zoom: 9.5, duration: 1100 });

    if (loc.country_iso3) {
      fetchAdminBoundaries(loc.country_iso3, 'ADM1').then((res) => {
        if (res.available && res.geojson) setAdm1Geojson(res.geojson);
      });
    }

    // Also open Live Weather for selected city automatically (Part 3 requirement!)
    selectCityAndOpenWeather(loc);
  };

  const resetToWorld = () => {
    setBreadcrumb({});
    setSelectedCountryId(null);
    setSelectedAdm1Name(null);
    setSelectedAdm2Name(null);
    setAdm1Geojson(null);
    setAdm2Geojson(null);
    setSelectionInfo(null);
    setBoundaryStatus(null);
    mapRef.current?.flyTo({ center: [18, 18], zoom: 1.55, duration: 850 });
  };

  const jumpContinent = (cont: string) => {
    const vp = CONTINENT_VIEWPORTS[cont] || CONTINENT_VIEWPORTS.World;
    setBreadcrumb({ continent: cont });
    setSelectedCountryId(null);
    setAdm1Geojson(null);
    setAdm2Geojson(null);
    setSelectionInfo(null);
    mapRef.current?.flyTo({ center: vp.center, zoom: vp.zoom, duration: 850 });
  };

  const toggleFullscreen = () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) wrapperRef.current.requestFullscreen?.();
    else document.exitFullscreen?.();
  };

  return (
    <div ref={wrapperRef} className="flex flex-col space-y-3 h-full">
      {/* Top Geographic Breadcrumb & Universal Search Bar */}
      <div className="glass-panel rounded-xl p-3 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center gap-1 text-xs font-mono">
          <button
            onClick={resetToWorld}
            className="px-2 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 font-bold border border-cyan-500/30"
          >
            World
          </button>
          {breadcrumb.continent && (
            <>
              <ChevronRight size={14} className="text-slate-600" />
              <button
                onClick={() => jumpContinent(breadcrumb.continent!)}
                className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700"
              >
                {breadcrumb.continent}
              </button>
            </>
          )}
          {breadcrumb.country && (
            <>
              <ChevronRight size={14} className="text-slate-600" />
              <span className="px-2 py-1 rounded bg-cyan-950/60 text-cyan-200 border border-cyan-500/30 font-semibold">
                {breadcrumb.country} {breadcrumb.countryIso3 ? `(${breadcrumb.countryIso3})` : ''}
              </span>
            </>
          )}
          {breadcrumb.state && (
            <>
              <ChevronRight size={14} className="text-slate-600" />
              <span className="px-2 py-1 rounded bg-sky-950/60 text-sky-200 border border-sky-500/30">
                {breadcrumb.state}
              </span>
            </>
          )}
          {breadcrumb.district && (
            <>
              <ChevronRight size={14} className="text-slate-600" />
              <span className="px-2 py-1 rounded bg-purple-950/60 text-purple-200 border border-purple-500/30">
                {breadcrumb.district}
              </span>
            </>
          )}
          {breadcrumb.city && (
            <>
              <ChevronRight size={14} className="text-slate-600" />
              <span className="px-2 py-1 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-500/30 font-bold">
                {breadcrumb.city}
              </span>
            </>
          )}
        </div>

        {/* Search & Continent Quick Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={breadcrumb.continent || 'World'}
            onChange={(e) => (e.target.value === 'World' ? resetToWorld() : jumpContinent(e.target.value))}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            {Object.keys(CONTINENT_VIEWPORTS).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-2.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search city, district, state, country..."
              className="pl-8 pr-8 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 w-64 sm:w-72"
            />
            {isSearching && <Loader2 size={14} className="absolute right-2.5 top-2.5 text-cyan-400 animate-spin" />}

            {searchResults.length > 0 && (
              <div className="absolute right-0 mt-1 w-80 max-h-72 overflow-y-auto bg-slate-950 border border-cyan-500/40 rounded-xl shadow-2xl z-40 divide-y divide-slate-800/80">
                {searchResults.map((r, i) => (
                  <button
                    key={`${r.id || r.name}-${i}`}
                    onClick={() => handleSearchSelect(r)}
                    className="w-full text-left px-3 py-2 hover:bg-cyan-950/50 transition-colors flex items-start justify-between gap-2 text-xs font-mono"
                  >
                    <div>
                      <div className="text-white font-semibold">{r.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {[r.admin2, r.admin1, r.country].filter(Boolean).join(' • ')}
                      </div>
                    </div>
                    <span className="text-[10px] text-cyan-400 shrink-0">
                      {r.latitude.toFixed(2)}°, {r.longitude.toFixed(2)}°
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Map + Inspector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
        {/* MapLibre Canvas */}
        <div
          className={`${
            selectionInfo ? 'lg:col-span-8' : 'lg:col-span-12'
          } relative rounded-xl overflow-hidden border border-cyan-500/25 bg-slate-950 ${
            compact ? 'h-[480px]' : 'min-h-[580px] h-[calc(100vh-250px)]'
          }`}
        >
          <div ref={mapContainerRef} className="w-full h-full" />

          {/* Top-Left Map Toolbar */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-10">
            <button
              onClick={() => setMapTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/30 text-xs font-mono text-slate-200 flex items-center space-x-1.5 backdrop-blur-md"
              title="Toggle Light / Dark Map Style"
            >
              {mapTheme === 'dark' ? <Sun size={13} className="text-amber-400" /> : <Moon size={13} className="text-cyan-400" />}
              <span>{mapTheme === 'dark' ? 'DARK GIS' : 'LIGHT GIS'}</span>
            </button>
            <button
              onClick={resetToWorld}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/30 text-xs font-mono text-cyan-300 flex items-center space-x-1 backdrop-blur-md"
            >
              <RotateCcw size={13} />
              <span>WORLD</span>
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/30 text-cyan-300 backdrop-blur-md"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          </div>

          {/* Layer Selector Pill Bar */}
          <div className="absolute bottom-10 left-3 flex flex-wrap items-center gap-1.5 z-10 max-w-xl">
            {(
              [
                ['countries', 'Countries'],
                ['adm1', 'States/Provinces'],
                ['adm2', 'Districts'],
                ['cities', 'Cities'],
                ['hazards', 'Hazards'],
                ['oceans', 'Oceans'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setVisibleLayers((prev) => ({ ...prev, [k]: !prev[k] }))}
                className={`px-2 py-1 rounded-md text-[10px] font-mono border backdrop-blur-md transition-colors ${
                  visibleLayers[k]
                    ? 'bg-cyan-950/85 border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-900/75 border-slate-700 text-slate-500'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Coordinate & Boundary Status HUD */}
          <div className="absolute bottom-3 left-3 px-3 py-1 rounded-md bg-slate-950/90 border border-cyan-500/25 text-[11px] font-mono text-cyan-300 flex items-center space-x-3 z-10">
            <span>
              LAT: {cursorCoords.lat.toFixed(4)}° | LON: {cursorCoords.lon.toFixed(4)}°
            </span>
            {admLoading && (
              <span className="flex items-center space-x-1 text-amber-300">
                <Loader2 size={11} className="animate-spin" />
                <span>Loading boundaries...</span>
              </span>
            )}
          </div>
        </div>

        {/* Right Geographic Intelligence Drawer */}
        {selectionInfo && (
          <div className="lg:col-span-4 glass-panel rounded-xl p-4 border border-cyan-500/25 flex flex-col justify-between space-y-4 overflow-y-auto max-h-[640px]">
            <div className="space-y-4">
              <div className="flex items-start justify-between border-b border-slate-800 pb-3">
                <div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
                    {selectionInfo.level} LEVEL
                  </span>
                  <h3 className="text-lg font-display font-bold text-white mt-1.5">{selectionInfo.title}</h3>
                  {selectionInfo.subtitle && (
                    <p className="text-xs font-mono text-slate-400">{selectionInfo.subtitle}</p>
                  )}
                  <p className="text-[11px] font-mono text-cyan-400 mt-1">
                    Centroid: {selectionInfo.lat.toFixed(3)}°, {selectionInfo.lon.toFixed(3)}°
                  </p>
                </div>
                <button
                  onClick={() =>
                    selectCityAndOpenWeather({
                      name: selectionInfo.title,
                      latitude: selectionInfo.lat,
                      longitude: selectionInfo.lon,
                      country: breadcrumb.country,
                      country_iso3: breadcrumb.countryIso3,
                      continent: breadcrumb.continent,
                      admin1: breadcrumb.state,
                      admin2: breadcrumb.district,
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-400/50 text-[11px] font-mono text-cyan-200 flex items-center space-x-1 shrink-0"
                >
                  <span>Full Weather</span>
                  <ExternalLink size={12} />
                </button>
              </div>

              {/* Boundary Availability Notice */}
              {boundaryStatus && (
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 text-[11px] font-mono text-slate-300 flex items-start space-x-2">
                  <Info size={14} className="text-cyan-400 shrink-0 mt-0.5" />
                  <span>{boundaryStatus}</span>
                </div>
              )}

              {/* Weather Summary */}
              <div className="p-3 rounded-xl bg-slate-900/70 border border-cyan-500/20 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                  <span>REPRESENTATIVE WEATHER</span>
                  <span className="text-[10px] text-cyan-400">Open-Meteo NWP</span>
                </div>
                {selectionInfo.weatherLoading ? (
                  <div className="flex items-center space-x-2 text-xs font-mono text-cyan-300 py-2">
                    <Loader2 size={14} className="animate-spin" />
                    <span>Fetching real-time coordinates weather...</span>
                  </div>
                ) : selectionInfo.weather?.current ? (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                      <div className="text-[10px] text-slate-400 flex items-center space-x-1">
                        <Thermometer size={11} className="text-amber-400" />
                        <span>TEMP</span>
                      </div>
                      <div className="text-base font-mono font-bold text-white mt-0.5">
                        {selectionInfo.weather.current.temperature_c ?? '--'}°C
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                      <div className="text-[10px] text-slate-400 flex items-center space-x-1">
                        <CloudRain size={11} className="text-cyan-400" />
                        <span>RAIN</span>
                      </div>
                      <div className="text-base font-mono font-bold text-cyan-300 mt-0.5">
                        {selectionInfo.weather.current.precipitation_mm ?? 0} mm
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                      <div className="text-[10px] text-slate-400 flex items-center space-x-1">
                        <Wind size={11} className="text-sky-400" />
                        <span>WIND</span>
                      </div>
                      <div className="text-base font-mono font-bold text-sky-300 mt-0.5">
                        {selectionInfo.weather.current.wind_speed_kmh ?? '--'} km/h
                      </div>
                    </div>
                    <div className="col-span-3 text-[10px] font-mono text-slate-400">
                      Condition: <span className="text-slate-200">{selectionInfo.weather.current.condition}</span> •
                      Humidity: {selectionInfo.weather.current.humidity_pct}% • Pressure:{' '}
                      {selectionInfo.weather.current.pressure_msl_hpa} hPa
                    </div>
                  </div>
                ) : (
                  <div className="text-xs font-mono text-rose-400">{selectionInfo.weatherError || 'Unavailable'}</div>
                )}
              </div>

              {/* Active Hazards inside region */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-300 font-bold flex items-center space-x-1.5">
                    <AlertTriangle size={14} className="text-orange-400" />
                    <span>HAZARDS IN BOUNDING REGION</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 font-bold">
                    {selectionInfo.hazardCount}
                  </span>
                </div>
                {selectionInfo.localHazards.length === 0 ? (
                  <div className="p-3 rounded-lg bg-slate-900/50 border border-slate-800 text-xs font-mono text-slate-400">
                    No active hazard events recorded inside this region for the selected filter window.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {selectionInfo.localHazards.map((ev) => (
                      <button
                        key={ev.event_id}
                        onClick={() => setSelectedEvent(ev)}
                        className="w-full text-left p-2 rounded-lg bg-slate-900/70 hover:bg-slate-800/80 border border-slate-800 transition-colors"
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono">
                          <span className="text-cyan-400 uppercase">{ev.hazard_type.replace('_', ' ')}</span>
                          <span className="text-amber-300 font-bold">{ev.severity_score.toFixed(0)}/100</span>
                        </div>
                        <div className="text-xs text-slate-200 truncate mt-0.5">{ev.title}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 text-[10px] font-mono text-slate-500">
              Click any country to load ADM1 states/provinces; click a state to load ADM2 districts where available in geoBoundaries.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
