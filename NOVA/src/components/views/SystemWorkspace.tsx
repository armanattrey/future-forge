import React, { useState, useEffect } from 'react';
import {
  Cpu,
  DollarSign,
  BarChart2,
  Puzzle,
  ShieldCheck,
  Power,
  RefreshCw,
  Zap,
  KeyRound,
  Trash2,
  CheckCircle2
} from 'lucide-react';
import {
  CloudProvider,
  LocalModel,
  PluginItem,
  AuditEvent,
  DensityMode,
  ModelCategory,
  ModelTier
} from '../../types';

interface CategoryInfo {
  label: string;
  need: string;
  bestFor: string;
}

interface SystemWorkspaceProps {
  density: DensityMode;
  cloudProviders: CloudProvider[];
  localModels: LocalModel[];
  modelCategories: Record<string, CategoryInfo>;
  activeTier: ModelTier;
  activeCategory: ModelCategory;
  selectedModelByCategory: Partial<Record<ModelCategory, string>>;
  onChangeModelPreference: (tier: ModelTier, category: ModelCategory, modelId?: string) => void;
  plugins: PluginItem[];
  auditLogs: AuditEvent[];
  hardware: {
    platform: string;
    chip?: string;
    unifiedMemoryTotalGb: number;
    unifiedMemoryAllocatedGb: number;
    metalMPSAcceleration: string;
    thermalState: string;
    memoryPressure: string;
  };
  zeroSpendActive: boolean;
  onToggleZeroSpend: () => void;
  onToggleModelLoad: (modelId: string, action: 'load' | 'unload') => void;
  onRunBenchmark: (modelId: string) => void;
  onTogglePlugin: (pluginId: string) => void;
  onTriggerPaidCallTest: (providerId: string) => void;
  onLogAudit: (action: string, domain: string, details: string) => void;
}

const CATEGORY_ORDER: ModelCategory[] = ['Coding', 'Reasoning', 'General', 'Lightweight', 'Vision', 'Embeddings'];

export const SystemWorkspace: React.FC<SystemWorkspaceProps> = ({
  cloudProviders,
  localModels,
  modelCategories,
  activeTier,
  activeCategory,
  selectedModelByCategory,
  onChangeModelPreference,
  plugins,
  auditLogs,
  hardware,
  zeroSpendActive,
  onToggleZeroSpend,
  onToggleModelLoad,
  onRunBenchmark,
  onTogglePlugin,
  onTriggerPaidCallTest,
  onLogAudit
}) => {
  const [activeTab, setActiveTab] = useState<'models' | 'cloud' | 'plugins' | 'audit'>('models');
  const [tierFilter, setTierFilter] = useState<'all' | ModelTier>('all');
  const [benchmarkingModelId, setBenchmarkingModelId] = useState<string | null>(null);
  const [runningModels, setRunningModels] = useState<{ id: string; name: string; sizeGb: number; vramGb: number; runner: string; expiresAt: string }[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [credentials, setCredentials] = useState<{ id: string; service: string; account: string; masked: string; lastUpdated: string }[]>([]);
  const [newKeyService, setNewKeyService] = useState('anthropic');
  const [newKeyValue, setNewKeyValue] = useState('');

  const handleScanRunning = async () => {
    setIsScanning(true);
    try {
      const res = await fetch('/api/local-ai/scan-running');
      const data = await res.json();
      if (data.running) {
        setRunningModels(data.running);
        onLogAudit('MODEL_SCAN', 'Local AI', `Scanned VRAM: ${data.running.length} active model(s)`);
      }
      onToggleModelLoad('', 'unload'); // sync models list
    } catch {
      // ignore
    } finally {
      setIsScanning(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'models') {
      handleScanRunning();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'cloud') {
      fetch('/api/keychain')
        .then(r => r.json())
        .then(d => {
          if (d.credentials) setCredentials(d.credentials);
        })
        .catch(() => {});
    }
  }, [activeTab]);

  const handleBenchmarkClick = (id: string) => {
    setBenchmarkingModelId(id);
    onRunBenchmark(id);
    setTimeout(() => setBenchmarkingModelId(null), 1500);
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyValue.trim()) return;
    const res = await fetch('/api/keychain/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: newKeyService,
        service: newKeyService.toUpperCase(),
        account: 'NOVA User',
        key: newKeyValue.trim()
      })
    });
    if (res.ok) {
      setNewKeyValue('');
      const listRes = await fetch('/api/keychain');
      const listData = await listRes.json();
      if (listData.credentials) setCredentials(listData.credentials);
      onLogAudit('KEYCHAIN_SAVE', 'Security', `Stored encrypted key for ${newKeyService}`);
    }
  };

  const handleRevokeKey = async (id: string) => {
    await fetch('/api/keychain/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    setCredentials(prev => prev.filter(c => c.id !== id));
    onLogAudit('KEYCHAIN_REVOKE', 'Security', `Revoked key ${id}`);
  };

  const filteredModels = tierFilter === 'all' ? localModels : localModels.filter(m => m.tier === tierFilter);

  return (
    <div className="grid grid-cols-12 gap-2.5 h-[calc(100vh-48px)] p-2.5 overflow-hidden text-xs">
      {/* Sub-nav */}
      <div className="col-span-12 flex flex-wrap items-center justify-between gap-2 nova-panel px-3 py-1.5 rounded-lg">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTab('models')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors ${
              activeTab === 'models' ? 'bg-slate-800 text-slate-100 border border-slate-700' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 text-sky-400" />
            <span>Local Models (Ollama)</span>
          </button>
          <button
            onClick={() => setActiveTab('cloud')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors ${
              activeTab === 'cloud' ? 'bg-slate-800 text-slate-100 border border-slate-700' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            <span>Cloud AI (Standby)</span>
          </button>
          <button
            onClick={() => setActiveTab('plugins')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors ${
              activeTab === 'plugins' ? 'bg-slate-800 text-slate-100 border border-slate-700' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Puzzle className="w-3.5 h-3.5 text-purple-400" />
            <span>Integrations</span>
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors ${
              activeTab === 'audit' ? 'bg-slate-800 text-slate-100 border border-slate-700' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
            <span>Audit Trail</span>
          </button>
        </div>

        <div className="flex items-center gap-3 font-mono text-[10px] text-slate-400">
          <span>UMA: <strong className="text-slate-200">{hardware.unifiedMemoryAllocatedGb.toFixed(1)} GB</strong> / {hardware.unifiedMemoryTotalGb} GB</span>
          <span>Thermal: <strong className="text-emerald-400">{hardware.thermalState || 'Nominal'}</strong></span>
        </div>
      </div>

      {/* Main Content */}
      <div className="col-span-12 h-[calc(100%-46px)] overflow-hidden">
        {/* TAB 1: Local Ollama Models by Work Category & Light/Heavy Tier */}
        {activeTab === 'models' && (
          <div className="nova-panel rounded-lg h-full flex flex-col overflow-hidden">
            {/* Tier & Filter Controls */}
            <div className="nova-panel-header px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="font-semibold text-slate-100">Active Inference Mode:</span>
                <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800 font-mono text-[10px]">
                  <button
                    onClick={() => onChangeModelPreference('light', activeCategory)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded transition-colors ${
                      activeTier === 'light' ? 'bg-slate-800 text-amber-300 font-semibold' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    <span>Light (Fast)</span>
                  </button>
                  <button
                    onClick={() => onChangeModelPreference('heavy', activeCategory)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded transition-colors ${
                      activeTier === 'heavy' ? 'bg-slate-800 text-sky-300 font-semibold' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Cpu className="w-3 h-3" />
                    <span>Heavy (Max Quality)</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1 font-mono text-[10px]">
                <button
                  type="button"
                  onClick={handleScanRunning}
                  disabled={isScanning}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-sky-950/40 text-sky-300 border border-sky-800/80 hover:bg-sky-900/50 transition-colors mr-1"
                  title="Scan Ollama VRAM for currently active models"
                >
                  <RefreshCw className={`w-3 h-3 ${isScanning ? 'animate-spin' : ''}`} />
                  <span>{isScanning ? 'Scanning...' : 'Scan Active'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/local-ai/stop-service', { method: 'POST' });
                    setRunningModels([]);
                    onLogAudit('OLLAMA_SERVICE_STOPPED', 'Local AI', 'Terminated Ollama service and all model runners');
                    onToggleModelLoad('', 'unload');
                  }}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-800 hover:text-red-300 hover:border-red-900 transition-colors mr-2"
                  title="Stop Ollama daemon and kill any running model processes"
                >
                  <Power className="w-3 h-3 text-red-400" />
                  <span>Stop Ollama</span>
                </button>
                <span className="text-slate-500 mr-1">Filter:</span>
                {(['all', 'light', 'heavy'] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setTierFilter(f)}
                    className={`px-2 py-0.5 rounded border transition-colors ${
                      tierFilter === f
                        ? 'bg-slate-800 text-slate-100 border-slate-600'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 flex-1 overflow-y-auto space-y-4">
              {/* Active Running Models in VRAM Scanner Card */}
              <div className={`p-3 rounded-xl border ${runningModels.length > 0 ? 'bg-amber-950/20 border-amber-800/60' : 'bg-slate-900/50 border-slate-800/80'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${runningModels.length > 0 ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
                    <span className="text-xs font-semibold text-slate-200">
                      {runningModels.length > 0
                        ? `${runningModels.length} Active Model(s) Loaded in VRAM`
                        : 'VRAM Clear — 0 Local Models Running (Free Cloud Tier Active)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleScanRunning}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-mono transition-colors"
                    >
                      {isScanning ? 'Scanning...' : 'Rescan VRAM'}
                    </button>
                    {runningModels.length > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch('/api/local-ai/stop-all', { method: 'POST' });
                          setRunningModels([]);
                          onToggleModelLoad('', 'unload');
                          onLogAudit('ALL_MODELS_STOPPED', 'Local AI', 'Turned off all running Ollama models');
                        }}
                        className="px-2.5 py-1 rounded bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800 text-[10px] font-mono font-semibold transition-colors flex items-center gap-1"
                      >
                        <Power className="w-3 h-3" />
                        <span>Turn Off All</span>
                      </button>
                    )}
                  </div>
                </div>

                {runningModels.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {runningModels.map(rm => (
                      <div key={rm.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                        <div>
                          <div className="font-mono font-semibold text-slate-100 text-[11px]">{rm.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {rm.vramGb} GB VRAM • {rm.runner} • Until {rm.expiresAt}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            onToggleModelLoad(rm.id, 'unload');
                            setRunningModels(prev => prev.filter(m => m.id !== rm.id));
                          }}
                          className="px-2 py-1 rounded bg-red-950/50 hover:bg-red-900/70 text-red-300 border border-red-800 text-[10px] font-mono flex items-center gap-1 transition-colors"
                        >
                          <Power className="w-3 h-3" />
                          <span>Turn Off</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {localModels.length === 0 && (
                <div className="p-4 rounded-lg nova-card text-center space-y-1.5">
                  <p className="text-slate-200 font-medium">No local Ollama models detected right now.</p>
                  <p className="text-slate-400 font-mono text-[11px]">
                    Start Ollama and pull models for your needs, e.g. <code className="text-sky-400">ollama pull qwen2.5-coder:7b</code> (Coding) or <code className="text-amber-300">ollama pull llama3.2:3b</code> (Light).
                  </p>
                </div>
              )}

              {CATEGORY_ORDER.map(cat => {
                const info = modelCategories[cat] || {
                  label: cat,
                  need: `Models suited for ${cat.toLowerCase()} workflows.`,
                  bestFor: cat
                };
                const modelsInCat = filteredModels.filter(m => m.domain === cat);
                const pinnedId = selectedModelByCategory[cat];

                return (
                  <div key={cat} className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-1">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-slate-100 text-xs">{info.label}</h4>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                            {modelsInCat.length} installed
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{info.need}</p>
                      </div>
                      <span className="text-[10px] font-mono text-slate-500">Best for: {info.bestFor}</span>
                    </div>

                    {modelsInCat.length === 0 ? (
                      <div className="p-2.5 rounded-lg border border-dashed border-slate-800 text-[11px] text-slate-500 font-mono">
                        No {tierFilter === 'all' ? '' : `${tierFilter} `}models currently categorized under {info.label}.
                      </div>
                    ) : (
                      <div className="space-y-2 font-mono">
                        {modelsInCat.map(model => {
                          const isPinned = pinnedId === model.id;
                          return (
                            <div key={model.id} className="p-3 rounded-lg nova-card space-y-2.5">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <Cpu className="w-4 h-4 text-sky-400 shrink-0" />
                                  <div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-slate-100 font-semibold text-xs font-sans">{model.name}</span>
                                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                                        model.tier === 'light'
                                          ? 'bg-amber-950/60 text-amber-300 border border-amber-800/50'
                                          : 'bg-sky-950/60 text-sky-300 border border-sky-800/50'
                                      }`}>
                                        {model.tier.toUpperCase()}
                                      </span>
                                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                                        model.status === 'resident' || model.status === 'loaded'
                                          ? 'bg-emerald-950/60 text-emerald-400'
                                          : 'bg-slate-800 text-slate-400'
                                      }`}>
                                        {model.status.toUpperCase()}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                                      <span>{model.sizeGb} GB</span>
                                      <span>•</span>
                                      <span>VRAM: {model.vramUsageGb} GB</span>
                                      <span>•</span>
                                      <span>{model.license}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    onClick={() => onChangeModelPreference(model.tier, cat, model.id)}
                                    className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors border ${
                                      isPinned
                                        ? 'bg-emerald-950/50 text-emerald-300 border-emerald-700'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>{isPinned ? 'Selected' : 'Use for ' + cat}</span>
                                  </button>

                                  <button
                                    onClick={() => handleBenchmarkClick(model.id)}
                                    disabled={benchmarkingModelId === model.id}
                                    className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs transition-colors border border-slate-700"
                                  >
                                    {benchmarkingModelId === model.id ? (
                                      <RefreshCw className="w-3 h-3 animate-spin text-purple-400" />
                                    ) : (
                                      <BarChart2 className="w-3 h-3 text-purple-400" />
                                    )}
                                    <span>Benchmark</span>
                                  </button>

                                  <button
                                    onClick={() => onToggleModelLoad(model.id, model.status === 'loaded' || model.status === 'resident' ? 'unload' : 'load')}
                                    className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors border ${
                                      model.status === 'loaded' || model.status === 'resident'
                                        ? 'bg-red-950/40 text-red-300 border-red-800 hover:bg-red-900/50'
                                        : 'bg-emerald-950/30 text-emerald-300 border-emerald-800 hover:bg-emerald-900/40'
                                    }`}
                                  >
                                    <Power className={`w-3 h-3 ${model.status === 'loaded' || model.status === 'resident' ? 'text-red-400' : 'text-emerald-400'}`} />
                                    <span>{model.status === 'loaded' || model.status === 'resident' ? 'Unload & Stop' : 'Launch & Load'}</span>
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 p-2 rounded bg-slate-950/70 border border-slate-800 text-[10px]">
                                <div><span className="text-slate-500 block">Reasoning</span><span className="text-slate-200 font-semibold">{model.benchmarkScore.reasoning || '—'}%</span></div>
                                <div><span className="text-slate-500 block">Coding</span><span className="text-slate-200 font-semibold">{model.benchmarkScore.coding || '—'}%</span></div>
                                <div><span className="text-slate-500 block">Instruction</span><span className="text-slate-200 font-semibold">{model.benchmarkScore.instructionFollowing || '—'}%</span></div>
                                <div><span className="text-slate-500 block">Speed</span><span className="text-sky-400 font-semibold">{model.benchmarkScore.latencyTokensPerSec || '—'} t/s</span></div>
                                <div><span className="text-slate-500 block">Efficiency</span><span className="text-slate-200 font-semibold">{model.benchmarkScore.memoryEfficiency}%</span></div>
                                <div><span className="text-slate-500 block">Reliability</span><span className="text-emerald-400 font-semibold">{model.benchmarkScore.reliability || '—'}%</span></div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: Cloud Providers (Standby for Future Subscriptions) + Keychain */}
        {activeTab === 'cloud' && (
          <div className="nova-panel rounded-lg h-full flex flex-col overflow-hidden">
            <div className="nova-panel-header px-4 py-2 flex items-center justify-between">
              <div>
                <span className="font-semibold text-slate-100 text-xs">Cloud AI Adapters — Standby for Future Subscriptions</span>
                <p className="text-[10px] text-slate-400">All inference currently runs locally on Ollama at $0.00. Add keys here whenever you activate a cloud plan.</p>
              </div>
              <button
                onClick={onToggleZeroSpend}
                className={`px-2.5 py-0.5 rounded text-xs font-mono font-medium border transition-colors ${
                  zeroSpendActive
                    ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800'
                    : 'bg-amber-950/60 text-amber-400 border-amber-800'
                }`}
              >
                {zeroSpendActive ? 'Zero-Spend ($0.00)' : 'Custom Mode'}
              </button>
            </div>

            <div className="p-3 flex-1 overflow-y-auto space-y-4 font-mono">
              <div className="space-y-2">
                {cloudProviders.map(provider => (
                  <div key={provider.id} className="p-3 rounded-lg nova-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-100 font-semibold text-xs font-sans">{provider.name}</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {provider.badge}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {provider.models.join(', ')}
                      </div>
                    </div>

                    <button
                      onClick={() => onTriggerPaidCallTest(provider.id)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-sans transition-colors border border-slate-700 shrink-0"
                    >
                      <DollarSign className="w-3 h-3 text-amber-400" />
                      <span>Preview Cost Gate</span>
                    </button>
                  </div>
                ))}
              </div>

              {/* Encrypted Credential Vault */}
              <div className="p-3 rounded-lg nova-card space-y-3">
                <div className="flex items-center gap-2 font-sans">
                  <KeyRound className="w-4 h-4 text-amber-400" />
                  <span className="font-semibold text-slate-100 text-xs">Encrypted Credential Vault (macOS Keychain + AES-256-GCM)</span>
                </div>

                <form onSubmit={handleSaveKey} className="flex flex-wrap items-center gap-2">
                  <select
                    value={newKeyService}
                    onChange={e => setNewKeyService(e.target.value)}
                    className="nova-input rounded px-2 py-1.5 text-xs"
                  >
                    <option value="anthropic">Anthropic</option>
                    <option value="openai">OpenAI</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="groq">Groq</option>
                  </select>
                  <input
                    type="password"
                    value={newKeyValue}
                    onChange={e => setNewKeyValue(e.target.value)}
                    placeholder="Paste future API key (stored encrypted, never plaintext)..."
                    className="flex-1 min-w-[200px] nova-input rounded px-2.5 py-1.5 text-xs focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-sans font-medium"
                  >
                    Save to Vault
                  </button>
                </form>

                {credentials.length > 0 && (
                  <div className="space-y-1.5">
                    {credentials.map(c => (
                      <div key={c.id} className="flex items-center justify-between p-2 rounded bg-slate-950/70 border border-slate-800 text-[11px]">
                        <div>
                          <span className="text-slate-200 font-semibold mr-2">{c.service}</span>
                          <span className="text-slate-400">{c.masked}</span>
                        </div>
                        <button
                          onClick={() => handleRevokeKey(c.id)}
                          className="text-red-400 hover:text-red-300 flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Revoke</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Plugins */}
        {activeTab === 'plugins' && (
          <div className="nova-panel rounded-lg h-full flex flex-col overflow-hidden">
            <div className="p-3 flex-1 overflow-y-auto space-y-2 font-mono">
              {plugins.map(plugin => (
                <div key={plugin.id} className="p-3 rounded-lg nova-card flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-100 font-semibold text-xs font-sans">{plugin.name}</span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                        plugin.status === 'active' ? 'bg-emerald-950/60 text-emerald-400' : 'bg-slate-800 text-slate-400'
                      }`}>
                        {plugin.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {plugin.isolation} • Heartbeat {plugin.lastHeartbeat}
                    </div>
                  </div>

                  <button
                    onClick={() => onTogglePlugin(plugin.id)}
                    className="px-2.5 py-1 rounded text-xs transition-colors border bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                  >
                    {plugin.status === 'active' ? 'Pause' : 'Activate'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: Audit */}
        {activeTab === 'audit' && (
          <div className="nova-panel rounded-lg h-full flex flex-col overflow-hidden">
            <div className="p-3 flex-1 overflow-y-auto space-y-1.5 font-mono text-[10px]">
              {auditLogs.map(log => (
                <div key={log.id} className="p-2 rounded nova-card flex items-center justify-between">
                  <div>
                    <span className="text-slate-200 font-semibold mr-2">{log.action}</span>
                    <span className="text-slate-400">{log.details}</span>
                  </div>
                  <span className="text-slate-500 shrink-0 ml-2">{log.timestamp}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
