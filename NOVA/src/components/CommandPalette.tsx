import React, { useState, useEffect } from 'react';
import {
  Command,
  Mic,
  Terminal,
  CheckSquare,
  FolderLock,
  Sliders,
  Cpu,
  FolderSync,
  DollarSign,
  ShieldCheck,
  RotateCcw,
  Power,
  Zap,
  X
} from 'lucide-react';
import { WorkspaceProfile } from '../types';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectProfile: (profile: WorkspaceProfile) => void;
  onRunBenchmark: () => void;
  onTriggerSync: () => void;
  onToggleZeroSpend: () => void;
  onOpenBiometrics: () => void;
  onRestoreSnapshot: () => void;
  onLoadModel?: () => void;
  onUnloadModel?: () => void;
  onStopOllama?: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onSelectProfile,
  onRunBenchmark,
  onTriggerSync,
  onToggleZeroSpend,
  onOpenBiometrics,
  onRestoreSnapshot,
  onLoadModel,
  onUnloadModel,
  onStopOllama
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const actions = [
    {
      id: 'prof-talk',
      title: 'Switch to Live Talk & Solar Particle Agent',
      category: 'Workspace Profiles',
      icon: <Mic className="w-4 h-4 text-amber-300" />,
      hotkey: '⌘1',
      run: () => { onSelectProfile('Live Talk'); onClose(); }
    },
    {
      id: 'prof-dev',
      title: 'Switch to Development Profile',
      category: 'Workspace Profiles',
      icon: <Terminal className="w-4 h-4 text-sky-400" />,
      hotkey: '⌘2',
      run: () => { onSelectProfile('Development'); onClose(); }
    },
    {
      id: 'prof-prod',
      title: 'Switch to Productivity & Tasks Profile',
      category: 'Workspace Profiles',
      icon: <CheckSquare className="w-4 h-4 text-emerald-400" />,
      hotkey: '⌘3',
      run: () => { onSelectProfile('Productivity'); onClose(); }
    },
    {
      id: 'prof-files',
      title: 'Switch to File Management & E2EE Vault',
      category: 'Workspace Profiles',
      icon: <FolderLock className="w-4 h-4 text-amber-400" />,
      hotkey: '⌘4',
      run: () => { onSelectProfile('File Management'); onClose(); }
    },
    {
      id: 'prof-sys',
      title: 'Switch to System Management & Ollama Models',
      category: 'Workspace Profiles',
      icon: <Sliders className="w-4 h-4 text-slate-300" />,
      hotkey: '⌘5',
      run: () => { onSelectProfile('System Management'); onClose(); }
    },
    {
      id: 'act-load-model',
      title: 'Launch & Load Active Ollama Model',
      category: 'Local AI',
      icon: <Zap className="w-4 h-4 text-emerald-400" />,
      hotkey: 'Action',
      run: () => { onLoadModel?.(); onClose(); }
    },
    {
      id: 'act-unload-model',
      title: 'Unload & Stop Active Model (Free VRAM)',
      category: 'Local AI',
      icon: <Power className="w-4 h-4 text-red-400" />,
      hotkey: 'Action',
      run: () => { onUnloadModel?.(); onClose(); }
    },
    {
      id: 'act-stop-ollama',
      title: 'Stop Ollama Service (Terminate Daemon & Runners)',
      category: 'Local AI',
      icon: <Power className="w-4 h-4 text-slate-400" />,
      hotkey: 'Action',
      run: () => { onStopOllama?.(); onClose(); }
    },
    {
      id: 'act-bench',
      title: 'Run Local Ollama Model Benchmark',
      category: 'Local AI',
      icon: <Cpu className="w-4 h-4 text-emerald-400" />,
      hotkey: 'Action',
      run: () => { onRunBenchmark(); onClose(); }
    },
    {
      id: 'act-sync',
      title: 'Create Encrypted Workspace Snapshot',
      category: 'Storage',
      icon: <FolderSync className="w-4 h-4 text-sky-400" />,
      hotkey: 'Action',
      run: () => { onTriggerSync(); onClose(); }
    },
    {
      id: 'act-zero-spend',
      title: 'Toggle Zero-Spend Mode',
      category: 'Cloud AI',
      icon: <DollarSign className="w-4 h-4 text-amber-400" />,
      hotkey: 'Action',
      run: () => { onToggleZeroSpend(); onClose(); }
    },
    {
      id: 'act-bio',
      title: 'Verify Touch ID (Unlock Autonomous Mode)',
      category: 'Security',
      icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
      hotkey: 'Action',
      run: () => { onOpenBiometrics(); onClose(); }
    },
    {
      id: 'act-restore',
      title: 'Restore Latest Encrypted Snapshot',
      category: 'Backups',
      icon: <RotateCcw className="w-4 h-4 text-purple-400" />,
      hotkey: 'Action',
      run: () => { onRestoreSnapshot(); onClose(); }
    }
  ];

  const filtered = actions.filter(a =>
    a.title.toLowerCase().includes(query.toLowerCase()) ||
    a.category.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/80 backdrop-blur-sm p-4">
      <div className="nova-panel rounded-xl max-w-xl w-full shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-nova-border">
          <Command className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Type a command or search profile (e.g. talk, dev, benchmark, touch id)..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 divide-y divide-slate-800/40">
          {filtered.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500">No matching commands found.</div>
          ) : (
            filtered.map(action => (
              <button
                key={action.id}
                onClick={action.run}
                className="w-full flex items-center justify-between p-2.5 rounded-lg hover:bg-slate-800/80 transition-colors text-left group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
                    {action.icon}
                  </div>
                  <div>
                    <span className="text-xs font-medium text-slate-200 block">{action.title}</span>
                    <span className="text-[10px] text-slate-500 font-mono">{action.category}</span>
                  </div>
                </div>
                <span className="text-[10px] text-slate-400 font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800">
                  {action.hotkey}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
