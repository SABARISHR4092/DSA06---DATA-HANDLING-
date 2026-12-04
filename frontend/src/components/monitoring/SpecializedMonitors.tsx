import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { useHazard } from '../../context/HazardContext';
import {
  fetchAirQualityMonitor,
  fetchOceanMarineMonitor,
  fetchSpaceWeather,
} from '../../services/api';
import { Factory, Anchor, Sun, Info, Loader2 } from 'lucide-react';

export const AirQualityMonitor: React.FC = () => {
  const { selectedCity, setSelectedEvent } = useHazard();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchAirQualityMonitor(selectedCity.latitude, selectedCity.longitude)
      .then(setData)
      .catch((e) => setError(e?.message || 'Air Quality API unavailable'))
      .finally(() => setLoading(false));
  }, [selectedCity.latitude, selectedCity.longitude]);

  if (loading) {
    return (
      <div className="glass-panel p-12 rounded-xl flex items-center justify-center space-x-2 text-sm font-mono text-cyan-300">
        <Loader2 size={18} className="animate-spin" />
        <span>Loading CAMS Atmospheric Air Quality telemetry for {selectedCity.name}...</span>
      </div>
    );
  }
  if (error) return <div className="p-4 rounded-xl bg-red-950/60 border border-red-500/40 text-xs font-mono text-red-200">{error}</div>;

  const curr = data?.current || {};
  const hourly: any[] = data?.hourly || [];
  const alerts: any[] = data?.global_aq_alerts || [];

  const aqChartOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    legend: { data: ['US AQI', 'PM2.5 (µg/m³)', 'PM10 (µg/m³)', 'Ozone (µg/m³)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    grid: { left: '3%', right: '3%', bottom: '5%', top: '18%', containLabel: true },
    xAxis: { type: 'category', data: hourly.map((h) => h.time?.slice(5, 16).replace('T', ' ')), axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: 'US AQI', type: 'line', smooth: true, data: hourly.map((h) => h.us_aqi), lineStyle: { color: '#eab308', width: 2.5 } },
      { name: 'PM2.5 (µg/m³)', type: 'line', smooth: true, data: hourly.map((h) => h.pm2_5), lineStyle: { color: '#ef4444', width: 2 } },
      { name: 'PM10 (µg/m³)', type: 'line', smooth: true, data: hourly.map((h) => h.pm10), lineStyle: { color: '#38bdf8', width: 1.8 } },
      { name: 'Ozone (µg/m³)', type: 'line', smooth: true, data: hourly.map((h) => h.ozone), lineStyle: { color: '#a855f7', width: 1.5 } },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20">
        <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
          <Factory size={20} className="text-lime-400" />
          <span>GLOBAL AIR QUALITY MONITOR — {selectedCity.name.toUpperCase()}</span>
        </h2>
        <p className="text-xs font-mono text-slate-400">
          {data?.provider} • {data?.data_type}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs font-mono">
        {[
          ['US AQI', curr.us_aqi, ''],
          ['EU AQI', curr.european_aqi, ''],
          ['PM2.5', curr.pm2_5, 'µg/m³'],
          ['PM10', curr.pm10, 'µg/m³'],
          ['OZONE (O₃)', curr.ozone, 'µg/m³'],
          ['NO₂', curr.nitrogen_dioxide, 'µg/m³'],
          ['SO₂', curr.sulphur_dioxide, 'µg/m³'],
          ['DUST', curr.dust, 'µg/m³'],
        ].map(([lbl, val, unit]) => (
          <div key={String(lbl)} className="glass-panel p-3 rounded-xl border border-lime-500/20">
            <div className="text-[10px] text-slate-400">{lbl}</div>
            <div className="text-lg font-bold text-lime-300 mt-1">
              {val ?? '--'} <span className="text-[10px] text-slate-400 font-normal">{unit}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
        <div className="text-xs font-mono font-bold text-slate-300 mb-2">72-HOUR POLLUTANT & AQI FORECAST ({selectedCity.name})</div>
        <div className="h-64">
          <ReactECharts option={aqChartOption} style={{ height: '100%', width: '100%' }} />
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="glass-panel p-4 rounded-xl border border-lime-500/20 text-xs font-mono">
          <div className="text-lime-300 font-bold mb-2">GLOBAL ELEVATED AIR QUALITY DETECTIONS ({alerts.length})</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {alerts.slice(0, 9).map((ev) => (
              <button key={ev.event_id} onClick={() => setSelectedEvent(ev)} className="text-left p-2.5 rounded-lg bg-slate-900/70 hover:bg-slate-800 border border-slate-800">
                <div className="text-white font-semibold truncate">{ev.title}</div>
                <div className="text-[10px] text-slate-400">{ev.region} • Severity {ev.severity_score}/100</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const OceanMarineMonitor: React.FC = () => {
  const { selectedCity } = useHazard();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchOceanMarineMonitor(selectedCity.latitude, selectedCity.longitude)
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedCity.latitude, selectedCity.longitude]);

  if (loading) {
    return (
      <div className="glass-panel p-12 rounded-xl flex items-center justify-center space-x-2 text-sm font-mono text-cyan-300">
        <Loader2 size={18} className="animate-spin" />
        <span>Loading Copernicus/Open-Meteo Marine wave & swell telemetry...</span>
      </div>
    );
  }

  const stations: any[] = data?.global_ocean_stations || [];
  const hourly: any[] = data?.hourly || [];

  const waveOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    legend: { data: ['Wave Height (m)', 'Swell Height (m)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    grid: { left: '3%', right: '3%', bottom: '5%', top: '18%', containLabel: true },
    xAxis: { type: 'category', data: hourly.map((h) => h.time?.slice(5, 16).replace('T', ' ')), axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', name: 'm', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      { name: 'Wave Height (m)', type: 'line', smooth: true, data: hourly.map((h) => h.wave_height_m), lineStyle: { color: '#38bdf8', width: 2.2 }, areaStyle: { color: 'rgba(56,189,248,0.16)' } },
      { name: 'Swell Height (m)', type: 'line', smooth: true, data: hourly.map((h) => h.swell_height_m), lineStyle: { color: '#22d3ee', width: 1.8, type: 'dashed' } },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20">
        <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
          <Anchor size={20} className="text-sky-400" />
          <span>OCEAN & MARINE CLIMATE MONITOR</span>
        </h2>
        <p className="text-xs font-mono text-slate-400">
          {data?.provider} • {data?.data_type}
        </p>
      </div>

      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
        <div className="text-xs font-mono font-bold text-slate-300 mb-2">
          SIGNIFICANT WAVE & SWELL HEIGHT FORECAST NEAR {selectedCity.name.toUpperCase()} (m)
        </div>
        {hourly.some((h) => h.wave_height_m !== null) ? (
          <div className="h-64">
            <ReactECharts option={waveOption} style={{ height: '100%', width: '100%' }} />
          </div>
        ) : (
          <div className="text-xs font-mono text-slate-400 py-6">
            {selectedCity.name} is an inland coordinate without marine grid coverage. See global ocean reference stations below:
          </div>
        )}
      </div>

      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono overflow-x-auto">
        <div className="text-sky-300 font-bold mb-3">GLOBAL OCEAN & OFFSHORE WAVE MONITORING NETWORK</div>
        <table className="w-full text-left">
          <thead>
            <tr className="text-slate-500 border-b border-slate-800">
              <th className="pb-2">OCEAN REGION / STATION</th>
              <th className="pb-2">COORDINATES</th>
              <th className="pb-2">WAVE HEIGHT</th>
              <th className="pb-2">SWELL HEIGHT</th>
              <th className="pb-2">WAVE PERIOD</th>
              <th className="pb-2">DIRECTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {stations.map((s) => (
              <tr key={s.name} className="hover:bg-slate-900/50">
                <td className="py-2 text-white font-semibold">{s.name}</td>
                <td className="py-2 text-slate-400">{s.lat}°, {s.lon}°</td>
                <td className="py-2 text-sky-300 font-bold">{s.wave_height ?? '--'} m</td>
                <td className="py-2 text-cyan-300">{s.swell_wave_height ?? '--'} m</td>
                <td className="py-2 text-slate-300">{s.wave_period ?? '--'} s</td>
                <td className="py-2 text-slate-300">{s.wave_direction ?? '--'}°</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const SpaceWeatherMonitor: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchSpaceWeather()
      .then(setData)
      .catch((e) => setError(e?.message || 'NOAA SWPC unavailable'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="glass-panel p-12 rounded-xl flex items-center justify-center space-x-2 text-sm font-mono text-amber-300">
        <Loader2 size={18} className="animate-spin" />
        <span>Loading NOAA Space Weather Prediction Center live telemetry...</span>
      </div>
    );
  }
  if (error) return <div className="p-4 rounded-xl bg-red-950/60 border border-red-500/40 text-xs font-mono text-red-200">{error}</div>;

  const kpSeries: any[] = data?.kp_index_series || [];
  const sw: any[] = data?.solar_wind || [];
  const scales0 = data?.noaa_scales?.['0'] || {};

  const kpOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    grid: { left: '3%', right: '3%', bottom: '5%', top: '12%', containLabel: true },
    xAxis: { type: 'category', data: kpSeries.map((k) => k.time_tag?.slice(5, 16)), axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: { type: 'value', max: 9, name: 'Kp Index', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
    series: [
      {
        name: 'Planetary Kp',
        type: 'bar',
        data: kpSeries.map((k) => ({
          value: k.kp,
          itemStyle: { color: k.kp >= 5 ? '#ef4444' : k.kp >= 4 ? '#f97316' : '#10b981' },
        })),
      },
    ],
  };

  const windOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,12,24,0.95)', textStyle: { color: '#e2e8f0', fontSize: 11 } },
    legend: { data: ['Solar Wind Speed (km/s)', 'Proton Density (p/cm³)'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
    grid: { left: '3%', right: '4%', bottom: '5%', top: '18%', containLabel: true },
    xAxis: { type: 'category', data: sw.map((s) => s.time_tag?.slice(11, 16)), axisLabel: { color: '#64748b', fontSize: 9 } },
    yAxis: [
      { type: 'value', name: 'km/s', splitLine: { lineStyle: { color: 'rgba(51,65,85,0.35)' } }, axisLabel: { color: '#64748b', fontSize: 10 } },
      { type: 'value', name: 'p/cm³', splitLine: { show: false }, axisLabel: { color: '#64748b', fontSize: 10 } },
    ],
    series: [
      { name: 'Solar Wind Speed (km/s)', type: 'line', smooth: true, data: sw.map((s) => s.speed_km_s), lineStyle: { color: '#f59e0b', width: 2 } },
      { name: 'Proton Density (p/cm³)', type: 'line', yAxisIndex: 1, smooth: true, data: sw.map((s) => s.density_p_cm3), lineStyle: { color: '#38bdf8', width: 1.8 } },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-amber-500/25">
        <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
          <Sun size={20} className="text-amber-400" />
          <span>SOLAR & SPACE WEATHER MONITOR (NOAA SWPC)</span>
        </h2>
        <p className="text-xs font-mono text-slate-400">
          {data?.provider} • {data?.data_type}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs font-mono">
        <div className="glass-panel p-3.5 rounded-xl border border-amber-500/25">
          <div className="text-slate-400">LATEST KP INDEX</div>
          <div className="text-2xl font-bold text-amber-300 mt-1">{data?.latest_kp?.kp ?? '--'} / 9</div>
          <div className="text-[10px] text-slate-400">Planetary geomagnetic activity</div>
        </div>
        <div className="glass-panel p-3.5 rounded-xl border border-cyan-500/25">
          <div className="text-slate-400">SOLAR WIND SPEED</div>
          <div className="text-2xl font-bold text-cyan-300 mt-1">{data?.latest_solar_wind?.speed_km_s ?? '--'} km/s</div>
          <div className="text-[10px] text-slate-400">DSCOVR L1 plasma</div>
        </div>
        <div className="glass-panel p-3.5 rounded-xl border border-purple-500/25">
          <div className="text-slate-400">IMF Bz (GSM)</div>
          <div className="text-2xl font-bold text-purple-300 mt-1">{data?.latest_imf?.bz_gsm_nt ?? '--'} nT</div>
          <div className="text-[10px] text-slate-400">Bt: {data?.latest_imf?.bt_nt ?? '--'} nT</div>
        </div>
        <div className="glass-panel p-3.5 rounded-xl border border-emerald-500/25">
          <div className="text-slate-400">GEOMAGNETIC SCALE</div>
          <div className="text-2xl font-bold text-emerald-300 mt-1">G{scales0?.G?.Scale ?? '0'}</div>
          <div className="text-[10px] text-slate-400">{scales0?.G?.Text || 'Quiet'}</div>
        </div>
        <div className="glass-panel p-3.5 rounded-xl border border-rose-500/25">
          <div className="text-slate-400">RADIO BLACKOUT / SOLAR RAD</div>
          <div className="text-2xl font-bold text-rose-300 mt-1">R{scales0?.R?.Scale ?? '0'} / S{scales0?.S?.Scale ?? '0'}</div>
          <div className="text-[10px] text-slate-400">{scales0?.R?.Text || 'Normal'}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-amber-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">PLANETARY Kp GEOMAGNETIC INDEX (3-HOUR INTERVALS)</div>
          <div className="h-64">
            <ReactECharts option={kpOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <div className="text-xs font-mono font-bold text-slate-300 mb-2">L1 SOLAR WIND SPEED & PROTON DENSITY</div>
          <div className="h-64">
            <ReactECharts option={windOption} style={{ height: '100%', width: '100%' }} />
          </div>
        </div>
      </div>
    </div>
  );
};
