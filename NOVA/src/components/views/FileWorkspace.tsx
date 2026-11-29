import React, { useState } from 'react';
import {
  FolderLock,
  FileText,
  RotateCcw,
  FolderSync,
  Sparkles
} from 'lucide-react';
import { DataClassificationItem, SnapshotItem, DensityMode } from '../../types';

interface FileWorkspaceProps {
  density: DensityMode;
  files: DataClassificationItem[];
  snapshots: SnapshotItem[];
  onClassifyText: (text: string, filename?: string) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onTriggerSync: () => void;
  isSyncing: boolean;
  onLogAudit: (action: string, domain: string, details: string) => void;
}

export const FileWorkspace: React.FC<FileWorkspaceProps> = ({
  files,
  snapshots,
  onClassifyText,
  onRestoreSnapshot,
  onTriggerSync,
  isSyncing
}) => {
  const [activeFilter, setActiveFilter] = useState<'All' | 'Public' | 'Internal' | 'Confidential' | 'Restricted'>('All');
  const [sandboxText, setSandboxText] = useState('');
  const [sandboxFilename, setSandboxFilename] = useState('');
  const [isClassifying, setIsClassifying] = useState(false);

  const filteredFiles = activeFilter === 'All'
    ? files
    : files.filter(f => f.classification === activeFilter);

  const handleTestClassify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sandboxText.trim()) return;
    setIsClassifying(true);
    onClassifyText(sandboxText.trim(), sandboxFilename.trim());
    setTimeout(() => {
      setIsClassifying(false);
      setSandboxText('');
      setSandboxFilename('');
    }, 300);
  };

  const getTierColor = (tier: string) => {
    switch (tier) {
      case 'Restricted':
        return 'text-red-400 bg-red-950/60 border-red-900/50';
      case 'Confidential':
        return 'text-amber-400 bg-amber-950/60 border-amber-900/50';
      case 'Internal':
        return 'text-sky-400 bg-sky-950/60 border-sky-900/50';
      case 'Public':
        return 'text-emerald-400 bg-emerald-950/60 border-emerald-900/50';
      default:
        return 'text-slate-400 bg-slate-900 border-slate-800';
    }
  };

  return (
    <div className="grid grid-cols-12 gap-2.5 h-[calc(100vh-48px)] p-2.5 overflow-hidden text-xs">
      {/* Left: Files & Encrypted Snapshots */}
      <div className="col-span-12 md:col-span-8 flex flex-col gap-2.5 overflow-hidden">
        <div className="nova-panel rounded-lg flex-1 flex flex-col overflow-hidden">
          <div className="nova-panel-header px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FolderLock className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-semibold text-slate-100 text-xs">Files & 4-Tier Classification</span>
            </div>

            <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded border border-slate-800 font-mono text-[10px]">
              {(['All', 'Public', 'Internal', 'Confidential', 'Restricted'] as const).map(tier => (
                <button
                  key={tier}
                  onClick={() => setActiveFilter(tier)}
                  className={`px-2 py-0.5 rounded transition-colors ${
                    activeFilter === tier
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5">
            <div className="space-y-1.5 font-mono">
              {filteredFiles.map(file => (
                <div
                  key={file.id}
                  className="p-2.5 rounded-lg nova-card flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-100 font-medium text-xs font-sans">{file.name}</span>
                        <span className={`text-[9px] px-1.5 py-0.5 rounded border font-semibold ${getTierColor(file.classification)}`}>
                          {file.classification}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {file.size} • {file.lastModified}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-[10px]">
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                      {file.syncRule.requireE2EE ? 'E2EE' : 'Plain'}
                    </span>
                    <span className={`px-2 py-0.5 rounded ${
                      file.syncRule.allowCloudSync ? 'text-emerald-400' : 'text-slate-500'
                    }`}>
                      {file.syncRule.allowCloudSync ? 'Sync Allowed' : 'Local Only'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Encrypted Snapshots */}
        <div className="nova-panel rounded-lg h-40 flex flex-col overflow-hidden">
          <div className="nova-panel-header px-3 py-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
              <RotateCcw className="w-3 h-3 text-purple-400" />
              <span>AES-256-GCM Encrypted Snapshots (30d / 12m Retention)</span>
            </div>
            <button
              onClick={onTriggerSync}
              disabled={isSyncing}
              className="flex items-center gap-1 text-[10px] text-sky-400 hover:text-sky-300 px-2 py-0.5 rounded border border-slate-800 bg-slate-900 transition-colors"
            >
              <FolderSync className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Encrypting...' : 'New Snapshot'}</span>
            </button>
          </div>
          <div className="p-2 flex-1 overflow-y-auto space-y-1 font-mono text-[10px]">
            {snapshots.length === 0 ? (
              <div className="p-3 text-center text-slate-500 font-sans">
                No encrypted snapshots yet. Click <strong>New Snapshot</strong> to archive your workspace.
              </div>
            ) : (
              snapshots.map(s => (
                <div key={s.id} className="p-1.5 rounded nova-card flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    <span className="text-purple-400 font-semibold">{s.id}</span>
                    <span className="text-slate-400">{s.filesCount} files ({s.sizeMb} MB)</span>
                    <span className="text-slate-500 hidden sm:inline">{s.checksum}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-slate-500 text-[9px]">{s.timestamp}</span>
                    <button
                      onClick={() => onRestoreSnapshot(s.id)}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                    >
                      Restore
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Right: Classifier Sandbox */}
      <div className="col-span-12 md:col-span-4 nova-panel rounded-lg flex flex-col overflow-hidden">
        <div className="nova-panel-header px-3 py-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-medium text-slate-200">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Classify Data (Conservative Default)</span>
          </div>
        </div>

        <form onSubmit={handleTestClassify} className="p-2.5 flex-1 flex flex-col gap-2 overflow-hidden">
          <input
            type="text"
            value={sandboxFilename}
            onChange={e => setSandboxFilename(e.target.value)}
            placeholder="Filename (optional)..."
            className="w-full p-2 rounded nova-input font-mono text-xs focus:outline-none"
          />

          <textarea
            value={sandboxText}
            onChange={e => setSandboxText(e.target.value)}
            placeholder="Paste text to test 4-tier security classification..."
            className="flex-1 w-full p-2 rounded nova-input font-mono text-xs focus:outline-none resize-none leading-relaxed"
          />

          <button
            type="submit"
            disabled={isClassifying || !sandboxText.trim()}
            className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-xs transition-colors border border-slate-700 flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>{isClassifying ? 'Classifying...' : 'Classify Content'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
