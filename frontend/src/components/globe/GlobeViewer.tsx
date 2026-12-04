import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import Globe from 'globe.gl';
import * as THREE from 'three';
import { useHazard } from '../../context/HazardContext';
import { HazardEvent } from '../../types';
import { Maximize2, Minimize2, RotateCcw, Sun, Cloud, Sparkles, Compass } from 'lucide-react';

const HAZARD_TYPE_COLORS: Record<string, string> = {
  earthquake: '#f97316',
  wildfire: '#ef4444',
  cyclone: '#a855f7',
  severe_storm: '#3b82f6',
  monsoon_rain: '#06b6d4',
  flood: '#38bdf8',
  volcano: '#dc2626',
  air_quality: '#84cc16',
  drought: '#eab308',
  tsunami: '#ec4899',
  landslide: '#d97706',
};

function computeSolarDirection(date: Date = new Date()): { dir: THREE.Vector3; subLat: number; subLon: number } {
  // Approximate astronomical solar declination and Greenwich Hour Angle
  const startOfYear = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((date.getTime() - startOfYear.getTime()) / 86400000) + 1;
  const declDeg = -23.44 * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365);
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const subLon = (12 - utcHours) * 15; // degrees east
  const phi = THREE.MathUtils.degToRad(90 - declDeg);
  const theta = THREE.MathUtils.degToRad(90 - subLon);
  // Match three-globe coordinate system: x = sin(phi)*cos(theta)? Wait: in three-globe, lng=0 is +Z, lng=90E is +X, lat=90N is +Y
  const latRad = THREE.MathUtils.degToRad(declDeg);
  const lonRad = THREE.MathUtils.degToRad(subLon);
  const x = Math.cos(latRad) * Math.sin(lonRad);
  const y = Math.sin(latRad);
  const z = Math.cos(latRad) * Math.cos(lonRad);
  void phi;
  void theta;
  return { dir: new THREE.Vector3(x, y, z).normalize(), subLat: declDeg, subLon };
}

export const GlobeViewer: React.FC<{ heightClass?: string; focusCoords?: { lat: number; lon: number; altitude?: number } | null }> = ({
  heightClass = 'min-h-[540px] h-full',
  focusCoords = null,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const globeInstance = useRef<any>(null);
  const cloudMeshRef = useRef<THREE.Mesh | null>(null);
  const nightMeshRef = useRef<THREE.Mesh | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hoveredEvent, setHoveredEvent] = useState<HazardEvent | null>(null);
  const [solarInfo, setSolarInfo] = useState(() => computeSolarDirection());

  const { events, layers, setSelectedEvent } = useHazard();

  const { ringEvents, allMarkerPoints, hexPoints } = useMemo(() => {
    const rings: any[] = [];
    const markers: any[] = [];
    const hex: { lat: number; lng: number; weight: number }[] = [];

    events.forEach((ev) => {
      hex.push({ lat: ev.lat, lng: ev.lon, weight: Math.max(0.2, ev.severity_score / 20.0) });

      const color =
        ev.hazard_type === 'earthquake'
          ? ev.severity_level === 'extreme'
            ? '#ef4444'
            : ev.severity_level === 'high'
            ? '#f97316'
            : '#eab308'
          : HAZARD_TYPE_COLORS[ev.hazard_type] || '#38bdf8';

      // Magnitude / severity-scaled marker radius
      let size = 0.35 + (ev.severity_score / 100) * 0.75;
      if (ev.hazard_type === 'earthquake') {
        size = Math.min(1.25, 0.25 + (ev.magnitude_or_value || 3.0) * 0.14);
      }

      markers.push({
        lat: ev.lat,
        lng: ev.lon,
        size,
        color,
        altitude: ev.hazard_type === 'cyclone' ? 0.032 : ev.hazard_type === 'earthquake' ? 0.018 : 0.022,
        rawEvent: ev,
      });

      if (ev.hazard_type === 'earthquake' || ev.hazard_type === 'cyclone' || ev.hazard_type === 'tsunami') {
        const intensity = ev.hazard_type === 'earthquake' ? Math.max(2.0, (ev.magnitude_or_value || 4) * 1.35) : 5.5;
        const rgb =
          color === '#ef4444'
            ? '239, 68, 68'
            : color === '#f97316'
            ? '249, 115, 22'
            : color === '#a855f7'
            ? '168, 85, 247'
            : color === '#ec4899'
            ? '236, 72, 153'
            : '234, 179, 8';
        rings.push({
          lat: ev.lat,
          lng: ev.lon,
          maxR: intensity,
          propagationSpeed: 1.2 + intensity * 0.18,
          repeatPeriod: 1300 - Math.min(750, intensity * 85),
          color: (t: number) => `rgba(${rgb}, ${Math.sqrt(1 - t)})`,
        });
      }
    });

    return { ringEvents: rings, allMarkerPoints: markers, hexPoints: hex };
  }, [events]);

  // Initialize Realistic Three.js + Globe.gl Earth
  useEffect(() => {
    if (!containerRef.current) return;

    const GlobeConstructor = Globe as any;
    const globe = new GlobeConstructor(containerRef.current)
      .globeImageUrl('/textures/earth-blue-marble.jpg')
      .bumpImageUrl('/textures/earth-topology.png')
      .backgroundImageUrl('/textures/night-sky.png')
      .showAtmosphere(layers.atmosphereGlow)
      .atmosphereColor('#38bdf8')
      .atmosphereAltitude(0.18)
      .pointOfView({ lat: 18, lng: 68, altitude: 2.15 }, 0);

    const controls = globe.controls();
    controls.autoRotate = layers.autoRotate;
    controls.autoRotateSpeed = 0.45;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 125;
    controls.maxDistance = 520;

    const scene: THREE.Scene = globe.scene();
    const radius: number = globe.getGlobeRadius ? globe.getGlobeRadius() : 100;
    const loader = new THREE.TextureLoader();

    // Enhance Earth material with specular ocean reflections
    const globeMat = globe.globeMaterial?.();
    if (globeMat) {
      loader.load('/textures/earth-water.png', (waterTex) => {
        globeMat.specularMap = waterTex;
        globeMat.specular = new THREE.Color('#38bdf8');
        globeMat.shininess = 16;
        globeMat.bumpScale = 2.4;
        globeMat.needsUpdate = true;
      });
    }

    // Remove harsh default scene lights and install physically-oriented Solar + Ambient lights
    scene.children.slice().forEach((child) => {
      if ((child as THREE.Light).isLight) {
        scene.remove(child);
      }
    });

    const solar = computeSolarDirection();
    setSolarInfo(solar);

    const ambientLight = new THREE.AmbientLight(0x94a3b8, layers.dayNightLighting ? 0.22 : 1.65);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const sunLight = new THREE.DirectionalLight(0xfffbeb, layers.dayNightLighting ? 2.15 : 0.9);
    sunLight.position.copy(solar.dir).multiplyScalar(420);
    scene.add(sunLight);
    sunLightRef.current = sunLight;

    // Night-side city lights shell (illuminates strictly on night hemisphere)
    loader.load('/textures/earth-night.jpg', (nightTex) => {
      const nightGeo = new THREE.SphereGeometry(radius * 1.0018, 64, 64);
      const nightMat = new THREE.ShaderMaterial({
        uniforms: {
          tNight: { value: nightTex },
          uSunDir: { value: solar.dir.clone() },
          uOpacity: { value: layers.cityLights && layers.dayNightLighting ? 0.92 : 0.0 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          void main() {
            vUv = uv;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D tNight;
          uniform vec3 uSunDir;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          void main() {
            float sunDot = dot(normalize(vWorldNormal), normalize(uSunDir));
            float nightFactor = smoothstep(0.14, -0.22, sunDot);
            vec3 city = texture2D(tNight, vUv).rgb;
            float lum = dot(city, vec3(0.299, 0.587, 0.114));
            float alpha = nightFactor * smoothstep(0.08, 0.55, lum) * uOpacity;
            gl_FragColor = vec4(city * vec3(1.15, 0.95, 0.7), alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const nightMesh = new THREE.Mesh(nightGeo, nightMat);
      nightMesh.rotation.y = -Math.PI / 2;
      scene.add(nightMesh);
      nightMeshRef.current = nightMesh;
    });

    // Separate rotating Cloud Sphere
    loader.load('/textures/earth-clouds.png', (cloudsTex) => {
      const cloudGeo = new THREE.SphereGeometry(radius * 1.013, 64, 64);
      const cloudMat = new THREE.MeshPhongMaterial({
        map: cloudsTex,
        transparent: true,
        opacity: layers.cloudLayer ? 0.42 : 0.0,
        depthWrite: false,
        shininess: 4,
      });
      const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
      cloudMesh.visible = layers.cloudLayer;
      scene.add(cloudMesh);
      cloudMeshRef.current = cloudMesh;
    });

    // Subtle 3D Starfield
    const starCount = 1600;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 620 + (i % 7) * 45;
      const theta = ((i * 137.508) % 360) * (Math.PI / 180);
      const phi = Math.acos(1 - (2 * (i + 0.5)) / starCount);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xcbd5e1, size: 1.4, transparent: true, opacity: 0.72 });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    globeInstance.current = globe;

    const animateClouds = () => {
      if (cloudMeshRef.current && cloudMeshRef.current.visible) {
        cloudMeshRef.current.rotation.y += 0.00022;
      }
      animFrameRef.current = requestAnimationFrame(animateClouds);
    };
    animFrameRef.current = requestAnimationFrame(animateClouds);

    const handleResize = () => {
      if (containerRef.current && globeInstance.current) {
        globeInstance.current.width(containerRef.current.clientWidth);
        globeInstance.current.height(containerRef.current.clientHeight);
      }
    };
    window.addEventListener('resize', handleResize);

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setTimeout(handleResize, 120);
    };
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('fullscreenchange', onFsChange);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (containerRef.current) containerRef.current.innerHTML = '';
      globeInstance.current = null;
      cloudMeshRef.current = null;
      nightMeshRef.current = null;
    };
  }, []);

  // Sync environmental toggles (auto-rotate, atmosphere, clouds, day/night, city lights)
  useEffect(() => {
    const globe = globeInstance.current;
    if (!globe) return;

    const controls = globe.controls();
    controls.autoRotate = layers.autoRotate;

    globe.showAtmosphere(layers.atmosphereGlow);

    if (cloudMeshRef.current) {
      cloudMeshRef.current.visible = layers.cloudLayer;
      const mat = cloudMeshRef.current.material as THREE.MeshPhongMaterial;
      mat.opacity = layers.cloudLayer ? 0.42 : 0.0;
    }

    if (ambientLightRef.current && sunLightRef.current) {
      ambientLightRef.current.intensity = layers.dayNightLighting ? 0.22 : 1.7;
      sunLightRef.current.intensity = layers.dayNightLighting ? 2.15 : 0.85;
    }

    if (nightMeshRef.current) {
      const mat = nightMeshRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uOpacity.value = layers.cityLights && layers.dayNightLighting ? 0.92 : 0.0;
    }
  }, [layers.autoRotate, layers.atmosphereGlow, layers.cloudLayer, layers.dayNightLighting, layers.cityLights]);

  // Smooth camera fly-to when focusCoords changes
  useEffect(() => {
    if (globeInstance.current && focusCoords) {
      globeInstance.current.pointOfView(
        { lat: focusCoords.lat, lng: focusCoords.lon, altitude: focusCoords.altitude ?? 1.5 },
        1100
      );
    }
  }, [focusCoords]);

  // Update rings
  useEffect(() => {
    if (!globeInstance.current) return;
    globeInstance.current
      .ringsData(ringEvents)
      .ringColor((d: any) => d.color)
      .ringMaxRadius('maxR')
      .ringPropagationSpeed('propagationSpeed')
      .ringRepeatPeriod('repeatPeriod');
  }, [ringEvents]);

  // Update hazard points & tooltips
  useEffect(() => {
    if (!globeInstance.current) return;
    globeInstance.current
      .pointsData(allMarkerPoints)
      .pointColor('color')
      .pointAltitude('altitude')
      .pointRadius('size')
      .pointResolution(14)
      .onPointHover((d: any) => setHoveredEvent(d?.rawEvent || null))
      .onPointClick((d: any) => {
        if (d?.rawEvent) {
          setSelectedEvent(d.rawEvent);
          globeInstance.current?.pointOfView(
            { lat: d.rawEvent.lat, lng: d.rawEvent.lon, altitude: 1.35 },
            850
          );
        }
      });
  }, [allMarkerPoints, setSelectedEvent]);

  // Update 3D Hex-bin Density Layer
  useEffect(() => {
    if (!globeInstance.current) return;
    const globe = globeInstance.current;
    if (!layers.hexDensity || hexPoints.length === 0) {
      globe.hexBinPointsData([]);
      return;
    }
    globe
      .hexBinPointsData(hexPoints)
      .hexBinPointWeight('weight')
      .hexBinResolution(3.8)
      .hexTopColor(() => 'rgba(6, 182, 212, 0.78)')
      .hexSideColor(() => 'rgba(14, 116, 144, 0.45)')
      .hexAltitude((d: any) => Math.min(0.35, d.sumWeight * 0.015 + 0.03))
      .hexBinMerge(true);
  }, [hexPoints, layers.hexDensity]);

  const handleResetCamera = useCallback(() => {
    globeInstance.current?.pointOfView({ lat: 18, lng: 68, altitude: 2.15 }, 950);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      wrapperRef.current.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }, []);

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full ${heightClass} overflow-hidden rounded-xl border border-cyan-500/20 bg-slate-950`}
    >
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-Right Quick Controls */}
      <div className="absolute top-3 right-3 flex items-center space-x-2 z-10">
        <div className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/80 backdrop-blur-md border border-cyan-500/20 text-[11px] font-mono text-slate-300">
          <Sun size={13} className="text-amber-400" />
          <span>
            Solar Subpoint: {solarInfo.subLat.toFixed(1)}°, {solarInfo.subLon.toFixed(1)}°
          </span>
        </div>
        <button
          onClick={handleResetCamera}
          className="p-2 rounded-lg bg-slate-900/85 hover:bg-slate-800 border border-cyan-500/30 text-cyan-300 transition-colors"
          title="Reset 3D Camera"
        >
          <RotateCcw size={15} />
        </button>
        <button
          onClick={handleToggleFullscreen}
          className="p-2 rounded-lg bg-slate-900/85 hover:bg-slate-800 border border-cyan-500/30 text-cyan-300 transition-colors"
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen 3D Earth'}
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      </div>

      {/* Hover Tooltip HUD */}
      {hoveredEvent && (
        <div className="absolute top-3 left-3 max-w-xs p-3 rounded-xl bg-slate-950/90 backdrop-blur-md border border-cyan-500/40 text-xs font-mono pointer-events-none z-10 shadow-xl">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
              {hoveredEvent.hazard_type.replace('_', ' ')}
            </span>
            <span className="text-amber-300 font-bold">{hoveredEvent.severity_score.toFixed(0)}/100</span>
          </div>
          <div className="text-white font-semibold leading-snug">{hoveredEvent.title}</div>
          <div className="text-slate-400 text-[10px] mt-1">
            {hoveredEvent.lat.toFixed(2)}°, {hoveredEvent.lon.toFixed(2)}° • {hoveredEvent.magnitude_or_value}{' '}
            {hoveredEvent.unit} • {hoveredEvent.source}
          </div>
        </div>
      )}

      {/* Bottom Engine Status Overlay */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-md bg-slate-900/80 backdrop-blur-md border border-cyan-500/20 text-[11px] font-mono text-cyan-300 flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping inline-block" />
          <span>NASA BLUE MARBLE 3D // CLOUDS & DAY/NIGHT TERMINATOR // {events.length} EVENTS</span>
        </div>
        <div className="hidden md:flex items-center space-x-3 px-3 py-1.5 rounded-md bg-slate-900/80 backdrop-blur-md border border-slate-800 text-[10px] font-mono text-slate-400">
          <span className="flex items-center space-x-1">
            <Cloud size={11} className="text-cyan-400" />
            <span>Clouds: {layers.cloudLayer ? 'ON' : 'OFF'}</span>
          </span>
          <span className="flex items-center space-x-1">
            <Sparkles size={11} className="text-amber-400" />
            <span>City Lights: {layers.cityLights ? 'ON' : 'OFF'}</span>
          </span>
          <span className="flex items-center space-x-1">
            <Compass size={11} className="text-cyan-400" />
            <span>Click marker to inspect</span>
          </span>
        </div>
      </div>
    </div>
  );
};
