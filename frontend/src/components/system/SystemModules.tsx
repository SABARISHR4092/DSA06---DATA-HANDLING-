import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { useHazard } from '../../context/HazardContext';
import {
  fetchAlertRules,
  createAlertRule,
  deleteAlertRule,
  fetchEvaluatedAlerts,
  fetchEnvironmentalReport,
  fetchCacheStats,
  clearBackendCache,
} from '../../services/api';
import { DataQualityPanel } from '../analytics/DataQualityPanel';
import { BellRing, FileSpreadsheet, HeartPulse, Settings, Plus, Trash2, Download, FileText, RefreshCw, Info } from 'lucide-react';

export const AlertCenter: React.FC = () => {
  const { setSelectedEvent } = useHazard();
  const [rules, setRules] = useState<any[]>([]);
  const [evalData, setEvalData] = useState<any>(null);

  const [name, setName] = useState('');
  const [hazardType, setHazardType] = useState('earthquake');
  const [metric, setMetric] = useState('magnitude_or_value');
  const [threshold, setThreshold] = useState(5.0);
  const [region, setRegion] = useState('All');

  const loadAll = async () => {
    const [r, ev] = await Promise.all([fetchAlertRules(), fetchEvaluatedAlerts()]);
    setRules(r);
    setEvalData(ev);
  };

  useEffect(() => {
    loadAll().catch(console.error);
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createAlertRule({ name: name.trim(), hazard_type: hazardType, metric, operator: '>=', threshold, region });
    setName('');
    loadAll();
  };

  const handleDelete = async (id: number) => {
    await deleteAlertRule(id);
    loadAll();
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <BellRing size={20} className="text-rose-400" />
            <span>CONFIGURABLE ALERT CENTER</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            User-defined threshold rules evaluated strictly against real ingested events ({evalData?.triggered_count ?? 0} matches)
          </p>
        </div>
        <button onClick={loadAll} className="px-3 py-1.5 rounded-lg bg-cyan-600/30 border border-cyan-400/40 text-xs font-mono text-cyan-200 flex items-center space-x-1">
          <RefreshCw size={13} />
          <span>Re-evaluate Rules</span>
        </button>
      </div>

      {/* Add Rule Form */}
      <form onSubmit={handleAdd} className="glass-panel rounded-xl p-4 border border-cyan-500/20 grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs font-mono">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Rule name (e.g. Bay of Bengal Storm Watch)"
          className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white"
        />
        <select value={hazardType} onChange={(e) => setHazardType(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-200">
          {['earthquake', 'wildfire', 'cyclone', 'flood', 'monsoon_rain', 'air_quality', 'severe_storm', 'tsunami', 'all'].map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <select value={metric} onChange={(e) => setMetric(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-200">
          <option value="magnitude_or_value">Raw Magnitude / Value</option>
          <option value="severity_score">Severity Score (0-100)</option>
        </select>
        <input
          type="number"
          step="0.5"
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white"
        />
        <button type="submit" className="px-3 py-1.5 rounded-lg bg-cyan-500 text-black font-bold flex items-center justify-center space-x-1">
          <Plus size={14} />
          <span>Add Rule</span>
        </button>
      </form>

      {/* Active Rules & Triggered Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 glass-panel p-4 rounded-xl border border-cyan-500/20 space-y-2 text-xs font-mono">
          <div className="text-cyan-300 font-bold mb-2">CONFIGURED THRESHOLD RULES ({rules.length})</div>
          {rules.map((r) => (
            <div key={r.id} className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2">
              <div>
                <div className="text-white font-semibold">{r.name}</div>
                <div className="text-[10px] text-slate-400">
                  {r.hazard_type} • {r.metric} {r.operator} {r.threshold} • Region: {r.region}
                </div>
              </div>
              <button onClick={() => handleDelete(r.id)} className="p-1.5 text-slate-500 hover:text-rose-400">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 glass-panel p-4 rounded-xl border border-rose-500/20 space-y-2 text-xs font-mono max-h-[480px] overflow-y-auto">
          <div className="text-rose-300 font-bold mb-2">MATCHED REAL-WORLD EVENTS ({evalData?.triggered_count ?? 0})</div>
          {(evalData?.triggered || []).map((t: any, idx: number) => (
            <button
              key={`${t.rule_id}-${t.event.event_id}-${idx}`}
              onClick={() => setSelectedEvent(t.event)}
              className="w-full text-left p-2.5 rounded-lg bg-slate-900/70 hover:bg-slate-800 border border-slate-800"
            >
              <div className="flex justify-between text-[10px] text-rose-300 font-bold">
                <span>RULE: {t.rule_name}</span>
                <span>{t.event.severity_score}/100</span>
              </div>
              <div className="text-white font-semibold mt-0.5">{t.event.title}</div>
              <div className="text-[10px] text-slate-400">{t.event.source} • {t.event.region} • {t.event.timestamp_utc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

const REPORT_TYPES = [
  'Country Environmental Report',
  'State / Regional Hazard Report',
  'District Weather & Risk Report',
  'City Weather Report',
  'Weekly Global Hazard Summary',
  'Monthly Climate Report',
  'Cyclone Monitoring Report',
  'Rainfall Analysis Report',
  'Historical Event Comparison Report',
];

export const EnvironmentalReports: React.FC = () => {
  const { selectedCity } = useHazard();
  const [reportType, setReportType] = useState(REPORT_TYPES[4]);
  const [region, setRegion] = useState('All');
  const [hazardType, setHazardType] = useState('all');
  const [report, setReport] = useState<any>(null);

  const loadReport = async () => {
    const res = await fetchEnvironmentalReport(reportType, region, hazardType);
    setReport(res);
  };

  useEffect(() => {
    loadReport().catch(console.error);
  }, [reportType, region, hazardType]);

  const exportCsvUrl = `/api/reports/generate?report_type=${encodeURIComponent(reportType)}&region=${encodeURIComponent(region === 'All' ? '' : region)}&hazard_type=${encodeURIComponent(hazardType)}&format=csv`;

  const handleExportPdf = () => {
    if (!report) return;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('EARTHWATCH V3 // ENVIRONMENTAL INTELLIGENCE REPORT', 14, 18);
    doc.setFontSize(10);
    doc.text(`Report Type: ${report.report_type}`, 14, 28);
    doc.text(`Geographic Scope: ${report.scope} (Active City Context: ${selectedCity.name})`, 14, 34);
    doc.text(`Generated UTC: ${report.generated_at_utc}`, 14, 40);
    doc.text(`Total Records: ${report.total_records} | Sources: ${(report.sources || []).join(', ')}`, 14, 46);
    doc.text('Summary By Hazard Type:', 14, 56);
    let y = 62;
    Object.entries(report.summary_by_type || {}).forEach(([k, v]) => {
      doc.text(`- ${k}: ${v}`, 18, y);
      y += 6;
    });
    y += 4;
    doc.text('Top Recorded Events:', 14, y);
    y += 6;
    (report.records || []).slice(0, 22).forEach((r: any) => {
      if (y > 278) {
        doc.addPage();
        y = 18;
      }
      doc.setFontSize(8);
      doc.text(`[${r.hazard_type.toUpperCase()}] ${String(r.title).slice(0, 72)} (${r.severity_score}/100, ${r.source})`, 14, y);
      y += 5;
    });
    doc.save(`earthwatch_${reportType.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`);
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <FileSpreadsheet size={20} className="text-cyan-400" />
            <span>ENVIRONMENTAL REPORTS & EXPORT CENTER</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Generate structured scientific reports with full source attribution, units, and CSV / PDF downloads
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <a
            href={exportCsvUrl}
            className="px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-xs font-mono text-emerald-200 flex items-center space-x-1"
          >
            <Download size={13} />
            <span>Export CSV</span>
          </a>
          <button
            onClick={handleExportPdf}
            className="px-3 py-1.5 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-400/50 text-xs font-mono text-cyan-200 flex items-center space-x-1"
          >
            <FileText size={13} />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
        <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white">
          {REPORT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={region} onChange={(e) => setRegion(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-slate-200">
          {['All', 'Asia', 'Southeast Asia', 'North America', 'South America', 'Europe', 'Africa', 'Oceania'].map((r) => (
            <option key={r} value={r}>{r === 'All' ? 'Global Scope' : r}</option>
          ))}
        </select>
        <select value={hazardType} onChange={(e) => setHazardType(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-slate-200">
          <option value="all">All Hazard Types</option>
          {['earthquake', 'wildfire', 'cyclone', 'flood', 'monsoon_rain', 'air_quality', 'volcano', 'drought'].map((h) => (
            <option key={h} value={h}>{h}</option>
          ))}
        </select>
      </div>

      {report && (
        <div className="glass-panel p-5 rounded-xl border border-cyan-500/20 space-y-4 text-xs font-mono">
          <div className="flex flex-wrap justify-between border-b border-slate-800 pb-3 gap-2">
            <div>
              <div className="text-base font-display font-bold text-white">{report.report_type}</div>
              <div className="text-slate-400">Scope: {report.scope} • City Context: {selectedCity.name} • Generated: {report.generated_at_utc}</div>
            </div>
            <div className="text-cyan-300 font-bold">{report.total_records} Verified Records</div>
          </div>

          <div className="flex flex-wrap gap-2">
            {Object.entries(report.summary_by_type || {}).map(([k, v]) => (
              <span key={k} className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-slate-200">
                {k}: <strong className="text-cyan-300">{String(v)}</strong>
              </span>
            ))}
          </div>

          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left">
              <thead>
                <tr className="text-slate-500 border-b border-slate-800">
                  <th className="pb-2">TYPE</th>
                  <th className="pb-2">TITLE</th>
                  <th className="pb-2">VALUE</th>
                  <th className="pb-2">SEVERITY</th>
                  <th className="pb-2">SOURCE</th>
                  <th className="pb-2">UTC TIME</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(report.records || []).slice(0, 50).map((r: any) => (
                  <tr key={r.event_id}>
                    <td className="py-1.5 text-cyan-300 uppercase">{r.hazard_type}</td>
                    <td className="py-1.5 text-white max-w-md truncate">{r.title}</td>
                    <td className="py-1.5 text-slate-300">{r.magnitude_or_value} {r.unit}</td>
                    <td className="py-1.5 text-amber-300">{r.severity_score}/100</td>
                    <td className="py-1.5 text-slate-400">{r.source}</td>
                    <td className="py-1.5 text-slate-400">{r.timestamp_utc.slice(0, 19).replace('T', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export const DataSourceHealth: React.FC = () => {
  const [cache, setCache] = useState<any>(null);
  useEffect(() => {
    fetchCacheStats().then(setCache).catch(console.error);
  }, []);

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
            <HeartPulse size={20} className="text-emerald-400" />
            <span>DATA SOURCE HEALTH, API CACHE & ETL TELEMETRY</span>
          </h2>
          <p className="text-xs font-mono text-slate-400">Live ingestion pipeline health, latency, deduplication, and SQLite API cache telemetry</p>
        </div>
        {cache && (
          <div className="flex items-center space-x-3 text-xs font-mono">
            <span className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-cyan-300">Cached Keys: {cache.entries_count}</span>
            <span className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-emerald-300">Hits: {cache.hits}</span>
            <span className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-amber-300">Misses: {cache.misses}</span>
          </div>
        )}
      </div>
      <DataQualityPanel />
    </div>
  );
};

export const SettingsPanel: React.FC = () => {
  const { units, setUnits, isAudioMuted, toggleAudioMute, isDemoMode, toggleDemoMode } = useHazard();
  const [cacheMsg, setCacheMsg] = useState<string | null>(null);

  const handleClearCache = async () => {
    const res = await clearBackendCache();
    setCacheMsg(`Cleared ${res.cleared} cached API entries. Existing hazard database records remain preserved.`);
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-xl p-4 border border-cyan-500/20">
        <h2 className="text-lg font-display font-bold text-white flex items-center space-x-2">
          <Settings size={20} className="text-cyan-400" />
          <span>SYSTEM SETTINGS & SCIENTIFIC GOVERNANCE</span>
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 space-y-4">
          <div className="text-cyan-300 font-bold">DISPLAY & PREFERENCES</div>
          <div className="flex items-center justify-between">
            <span className="text-slate-300">Measurement Units</span>
            <button onClick={() => setUnits(units === 'metric' ? 'imperial' : 'metric')} className="px-3 py-1.5 rounded bg-cyan-600/30 border border-cyan-400/50 text-cyan-200 font-bold">
              {units === 'metric' ? 'Metric (°C, km/h, mm)' : 'Imperial (°F, mph)'}
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-300">Emergency Siren Audio</span>
            <button onClick={toggleAudioMute} className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
              {isAudioMuted ? 'Muted' : 'Enabled'}
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-300">Data Mode</span>
            <button onClick={toggleDemoMode} className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
              {isDemoMode ? 'Cached Mode' : 'Live Open APIs'}
            </button>
          </div>
          <div className="pt-2 border-t border-slate-800 space-y-2">
            <button onClick={handleClearCache} className="px-3 py-1.5 rounded bg-amber-600/25 border border-amber-400/40 text-amber-200">
              Clear Transient Weather/Geo API Cache
            </button>
            {cacheMsg && <div className="text-[11px] text-emerald-300">{cacheMsg}</div>}
          </div>
        </div>

        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 space-y-2 text-[11px] text-slate-300">
          <div className="text-cyan-300 font-bold flex items-center space-x-1.5">
            <Info size={14} />
            <span>SCIENTIFIC ACCURACY & DATA INTEGRITY POLICY</span>
          </div>
          <ul className="list-disc pl-4 space-y-1 text-slate-400">
            <li>Model-derived NWP current weather conditions are explicitly labeled and never represented as METAR station observations.</li>
            <li>Historical climate trends use ECMWF ERA5 Reanalysis via Open-Meteo Archive, separated from 7-day weather forecasts.</li>
            <li>Administrative boundaries come exclusively from Natural Earth and geoBoundaries gbOpen polygons.</li>
            <li>Correlation metrics explicitly distinguish statistical association from causation.</li>
            <li>All existing SQLite hazard records and data quality audit logs are preserved non-destructively.</li>
          </ul>
        </div>
      </div>
    </div>
  );
};
