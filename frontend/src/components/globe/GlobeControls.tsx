import React from 'react';
import { useHazard } from '../../context/HazardContext';
import { Play, Pause, RotateCcw, Layers, Radio, Sun, Cloud, Sparkles } from 'lucide-react';

export const GlobeControls: React.FC = () => {
  const { layers, setLayers, playback, setPlayback } = useHazard();

  const toggleLayer = (key: keyof typeof layers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const togglePlay = () => {
    setPlayback((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
  };

  const setSpeed = (spd: number) => {
    setPlayback((prev) => ({ ...prev, speed: spd }));
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setPlayback((prev) => ({ ...prev, progress: val, isPlaying: false }));
  };

  return (
    <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 text-xs font-mono space-y-4">
      {/* Visual Layer Toggles */}
      <div>
        <div className="text-slate-400 font-bold mb-2 flex items-center space-x-1">
          <Layers size={14} className="text-cyan-400" />
          <span>3D GEOSPATIAL HAZARD LAYERS</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { key: 'earthquakes', label: 'Earthquakes', color: 'border-orange-500/60' },
            { key: 'wildfires', label: 'Wildfires (FRP)', color: 'border-red-500/60' },
            { key: 'cyclones', label: 'Cyclones', color: 'border-purple-500/60' },
            { key: 'severeStorms', label: 'Severe Storms', color: 'border-blue-500/60' },
            { key: 'floods', label: 'Floods', color: 'border-sky-500/60' },
            { key: 'volcanoes', label: 'Volcanoes', color: 'border-rose-500/60' },
            { key: 'landslides', label: 'Landslides', color: 'border-amber-600/60' },
            { key: 'tsunamis', label: 'Tsunamis', color: 'border-pink-500/60' },
            { key: 'monsoon', label: 'Monsoon Rain', color: 'border-cyan-500/60' },
            { key: 'airQuality', label: 'Air Quality', color: 'border-lime-500/60' },
            { key: 'droughts', label: 'Droughts', color: 'border-yellow-500/60' },
            { key: 'hexDensity', label: '3D Hex Density', color: 'border-cyan-400/60' },
          ].map(({ key, label, color }) => (
            <button
              key={key}
              onClick={() => toggleLayer(key as keyof typeof layers)}
              className={`px-2.5 py-1.5 rounded-lg border text-left transition-all flex items-center justify-between ${
                layers[key as keyof typeof layers]
                  ? `bg-cyan-950/40 text-cyan-200 ${color}`
                  : 'bg-slate-900/40 text-slate-500 border-slate-800'
              }`}
            >
              <span className="truncate">{label}</span>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ml-1 ${
                  layers[key as keyof typeof layers] ? 'bg-cyan-400' : 'bg-slate-700'
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      {/* Orbit & Atmospheric Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => toggleLayer('autoRotate')}
            className={`px-2.5 py-1.5 rounded-lg border transition-colors flex items-center space-x-1.5 ${
              layers.autoRotate ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <Radio size={13} className={layers.autoRotate ? 'animate-spin' : ''} />
            <span>AUTO-ROTATE</span>
          </button>
          <button
            onClick={() => toggleLayer('cloudLayer')}
            className={`px-2.5 py-1.5 rounded-lg border transition-colors flex items-center space-x-1.5 ${
              layers.cloudLayer ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <Cloud size={13} />
            <span>CLOUDS</span>
          </button>
          <button
            onClick={() => toggleLayer('dayNightLighting')}
            className={`px-2.5 py-1.5 rounded-lg border transition-colors flex items-center space-x-1.5 ${
              layers.dayNightLighting ? 'bg-amber-600/20 border-amber-400/60 text-amber-200' : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <Sun size={13} />
            <span>DAY/NIGHT</span>
          </button>
          <button
            onClick={() => toggleLayer('cityLights')}
            className={`px-2.5 py-1.5 rounded-lg border transition-colors flex items-center space-x-1.5 ${
              layers.cityLights ? 'bg-amber-600/20 border-amber-400/60 text-amber-200' : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <Sparkles size={13} />
            <span>CITY LIGHTS</span>
          </button>
          <button
            onClick={() => toggleLayer('atmosphereGlow')}
            className={`px-2.5 py-1.5 rounded-lg border transition-colors flex items-center space-x-1.5 ${
              layers.atmosphereGlow ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <span>ATMOSPHERE</span>
          </button>
        </div>

        {/* Speed Toggles */}
        <div className="flex items-center space-x-1">
          <span className="text-slate-500 mr-1">REPLAY:</span>
          {[1, 5, 10].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`px-2 py-1 rounded text-xs ${
                playback.speed === s ? 'bg-cyan-500 text-black font-bold' : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Time-Lapse Playback Slider */}
      <div className="pt-2 border-t border-slate-800 space-y-1.5">
        <div className="flex items-center justify-between text-slate-400">
          <div className="flex items-center space-x-2">
            <button
              onClick={togglePlay}
              className="p-1.5 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/40 text-cyan-200"
            >
              {playback.isPlaying ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button
              onClick={() => setPlayback((prev) => ({ ...prev, progress: 0, isPlaying: true }))}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              title="Replay from start"
            >
              <RotateCcw size={14} />
            </button>
            <span className="text-cyan-300 font-semibold">
              TIME-LAPSE PLAYBACK // {playback.progress.toFixed(0)}%
            </span>
          </div>
          <span className="text-slate-500">
            {playback.progress === 100 ? 'REAL-TIME LIVE' : 'HISTORICAL REPLAY'}
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          step="0.5"
          value={playback.progress}
          onChange={handleSliderChange}
          className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
        />
      </div>
    </div>
  );
};
