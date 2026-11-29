import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Cpu,
  DollarSign,
  FolderSync,
  Terminal,
  Mic,
  CheckSquare,
  FolderLock,
  Sliders,
  Sun,
  Moon,
  Command,
  BellRing
} from 'lucide-react';
import { WorkspaceProfile, ThemeMode } from '../types';

interface HeaderProps {
  activeProfile: WorkspaceProfile;
  setActiveProfile: (profile: WorkspaceProfile) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  onOpenBiometric: () => void;
  autonomousUnlocked: boolean;
  onOpenCommandPalette: () => void;
  pendingApprovalCount: number;
  onOpenApprovalModal: () => void;
  zeroSpendActive: boolean;
  onToggleZeroSpend: () => void;
  onTriggerSync: () => void;
  isSyncing: boolean;
  memoryAllocatedGb: number;
  memoryTotalGb: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeProfile,
  setActiveProfile,
  theme,
  setTheme,
  onOpenBiometric,
  autonomousUnlocked,
  onOpenCommandPalette,
  pendingApprovalCount,
  onOpenApprovalModal,
  zeroSpendActive,
  onToggleZeroSpend,
  onTriggerSync,
  isSyncing,
  memoryAllocatedGb,
  memoryTotalGb
}) => {
  const profiles: { id: WorkspaceProfile; label: string; icon: React.ReactNode }[] = [
    { id: 'Live Talk', label: 'Live Talk', icon: <Mic className="w-3.5 h-3.5" /> },
    { id: 'Development', label: 'Dev', icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'Productivity', label: 'Tasks', icon: <CheckSquare className="w-3.5 h-3.5" /> },
    { id: 'File Management', label: 'Files', icon: <FolderLock className="w-3.5 h-3.5" /> },
    { id: 'System Management', label: 'System', icon: <Sliders className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="h-12 nova-panel border-x-0 border-t-0 px-4 flex items-center justify-between select-none">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="w-2 h-2 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.75)]" />
        <span className="font-semibold text-sm tracking-widest text-slate-100 font-mono">NOVA</span>
      </div>

      {/* Profiles */}
      <nav className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800/80">
        {profiles.map(p => {
          const isActive = activeProfile === p.id;
          return (
            <button
              key={p.id}
              onClick={() => setActiveProfile(p.id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
                isActive
                  ? 'bg-slate-800 text-slate-100 shadow-sm border border-slate-700/60'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              {p.icon}
              <span>{p.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Telemetry & Controls */}
      <div className="flex items-center gap-2 text-xs font-mono">
        {/* Zero-Spend Dial */}
        <button
          onClick={onToggleZeroSpend}
          className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900/80 border border-slate-800 hover:border-slate-700 text-slate-300 transition-colors"
          title="Zero-Spend Policy ($0.00 default; cloud subscriptions on standby)"
        >
          <DollarSign className={`w-3 h-3 ${zeroSpendActive ? 'text-emerald-400' : 'text-amber-400'}`} />
          <span className="text-slate-200">{zeroSpendActive ? '$0.00' : 'Custom'}</span>
        </button>

        {/* UMA Memory */}
        <div
          className="hidden md:flex items-center gap-1 px-2 py-1 rounded bg-slate-900/80 border border-slate-800 text-slate-300"
          title={`Unified Memory: ${memoryAllocatedGb.toFixed(1)} GB of ${memoryTotalGb} GB`}
        >
          <Cpu className="w-3 h-3 text-sky-400" />
          <span>{memoryAllocatedGb.toFixed(1)}G</span>
        </div>

        {/* Encrypted Snapshot */}
        <button
          onClick={onTriggerSync}
          disabled={isSyncing}
          className="p-1 rounded bg-slate-900/80 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
          title="Create Encrypted Backup Snapshot"
        >
          <FolderSync className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-sky-400' : ''}`} />
        </button>

        {/* Touch ID */}
        <button
          onClick={onOpenBiometric}
          className={`p-1 rounded bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-colors ${
            autonomousUnlocked ? 'text-emerald-400' : 'text-amber-400'
          }`}
          title={autonomousUnlocked ? 'Touch ID Verified (Autonomous Mode Unlocked)' : 'Verify Touch ID to Unlock Autonomous Mode'}
        >
          {autonomousUnlocked ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
        </button>

        {pendingApprovalCount > 0 && (
          <button
            onClick={onOpenApprovalModal}
            className="flex items-center gap-1 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs animate-pulse"
            title="Paid Call Requires Confirmation"
          >
            <BellRing className="w-3 h-3 text-amber-400" />
            <span>{pendingApprovalCount}</span>
          </button>
        )}

        <div className="h-4 w-[1px] bg-slate-800 mx-0.5" />

        <button
          onClick={onOpenCommandPalette}
          className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
          title="Command Palette (⌘K)"
        >
          <Command className="w-3 h-3" />
          <span className="text-[10px]">⌘K</span>
        </button>

        {/* Dark / Monochrome Light Theme */}
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="p-1.5 rounded border border-slate-800 hover:border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200 transition-colors"
          title={theme === 'dark' ? 'Switch to Monochrome Light Theme' : 'Switch to Dark Theme'}
        >
          {theme === 'dark' ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
        </button>
      </div>
    </header>
  );
};
