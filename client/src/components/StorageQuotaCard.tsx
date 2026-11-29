import React, { useState, useEffect } from 'react';
import { getStorageReport, requestPersistence, StorageReport } from '../services/storageQuota';
import { exportSemesterArchive } from '../services/archiveExport';
import { HardDrive, ShieldCheck, AlertTriangle, Download } from 'lucide-react';

export const StorageQuotaCard: React.FC = () => {
  const [report, setReport] = useState<StorageReport | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  useEffect(() => {
    getStorageReport().then(setReport);
  }, []);

  const handleRequestPersistence = async () => {
    const granted = await requestPersistence();
    if (granted) {
      const updated = await getStorageReport();
      setReport(updated);
    }
  };

  const handleExport = async (format: 'html' | 'json') => {
    const res = await exportSemesterArchive(format);
    setExportStatus(`Exported ${res.itemCount} items (${res.filename})`);
    setTimeout(() => setExportStatus(null), 4000);
  };

  if (!report) return null;

  const isWarning = report.usagePercent > 80;
  const isCritical = report.usagePercent > 95;

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-blue-700" />
          <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Local Storage Health
          </span>
        </div>
        {report.isPersisted ? (
          <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            <ShieldCheck className="w-3 h-3" />
            Persistent
          </span>
        ) : (
          <button
            onClick={handleRequestPersistence}
            className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 hover:bg-blue-100 transition"
          >
            Request Persistence
          </button>
        )}
      </div>

      {/* Usage bar */}
      <div className="space-y-2">
        <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isCritical
                ? 'bg-rose-500'
                : isWarning
                ? 'bg-amber-500'
                : 'bg-blue-600'
            }`}
            style={{ width: `${Math.min(report.usagePercent, 100)}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            <span className="font-bold text-slate-800">{report.usedFormatted}</span> used
          </span>
          <span>
            {report.quotaFormatted} available
          </span>
        </div>
      </div>

      {isCritical && (
        <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 p-2.5 rounded-xl border border-rose-200">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span className="font-semibold">Storage nearly full. Clear old downloaded lessons or submissions to free space.</span>
        </div>
      )}

      {/* Portable Semester Archive Export */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-500">Portable Archive</span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => handleExport('html')}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1 transition"
          >
            <Download className="w-3 h-3" />
            <span>HTML</span>
          </button>
          <button
            onClick={() => handleExport('json')}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1 transition"
          >
            <Download className="w-3 h-3" />
            <span>JSON</span>
          </button>
        </div>
      </div>
      {exportStatus && (
        <div className="text-[11px] text-emerald-700 font-medium">{exportStatus}</div>
      )}
    </div>
  );
};
