import React from 'react';
import { useHazard } from '../../context/HazardContext';
import { Database, CheckCircle2, AlertCircle, Clock, Cpu } from 'lucide-react';

export const DataQualityPanel: React.FC = () => {
  const { dataQuality } = useHazard();

  return (
    <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 text-xs font-mono">
      <div className="flex items-center justify-between pb-3 border-b border-cyan-500/20 mb-3">
        <div className="flex items-center space-x-2 text-cyan-300 font-bold">
          <Cpu size={16} className="text-cyan-400" />
          <span>DATA QUALITY, ETL HEALTH & REFRESH COUNTERS</span>
        </div>
        <span className="text-slate-400 text-[11px]">7 LIVE PIPELINES ACTIVE</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-slate-500 border-b border-slate-800 pb-2">
              <th className="pb-2 font-normal">DATA FEED / SOURCE</th>
              <th className="pb-2 font-normal">STATUS</th>
              <th className="pb-2 font-normal">INGESTED</th>
              <th className="pb-2 font-normal">DUPS REMOVED</th>
              <th className="pb-2 font-normal">NULLS PATCHED</th>
              <th className="pb-2 font-normal">LATENCY</th>
              <th className="pb-2 font-normal text-right">NEXT REFRESH</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {dataQuality.map(row => {
              const statusBadge =
                row.status === 'healthy' ? 'text-emerald-400 bg-emerald-950/60 border-emerald-500/40' :
                row.status === 'demo_mode' ? 'text-amber-300 bg-amber-950/60 border-amber-500/40' :
                row.status === 'degraded' ? 'text-orange-400 bg-orange-950/60 border-orange-500/40' :
                'text-red-400 bg-red-950/60 border-red-500/40';

              return (
                <tr key={row.source_key} className="hover:bg-slate-900/40 transition-colors">
                  <td className="py-2.5 font-bold text-slate-200">{row.source}</td>
                  <td className="py-2.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${statusBadge}`}>
                      {row.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-2.5 text-cyan-300">{row.records_ingested.toLocaleString()}</td>
                  <td className="py-2.5 text-slate-400">{row.duplicates_removed}</td>
                  <td className="py-2.5 text-slate-400">{row.nulls_handled}</td>
                  <td className="py-2.5 text-slate-300">{row.last_latency_ms.toFixed(0)} ms</td>
                  <td className="py-2.5 text-right font-bold text-cyan-400">
                    {row.next_refresh_in_seconds}s
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
