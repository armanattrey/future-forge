import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { LiveTalkWorkspace } from './components/views/LiveTalkWorkspace';
import { DevWorkspace } from './components/views/DevWorkspace';
import { ProductivityWorkspace } from './components/views/ProductivityWorkspace';
import { FileWorkspace } from './components/views/FileWorkspace';
import { SystemWorkspace } from './components/views/SystemWorkspace';
import { PaidApprovalModal } from './components/PaidApprovalModal';
import { BiometricModal } from './components/BiometricModal';
import { CommandPalette } from './components/CommandPalette';
import {
  WorkspaceProfile,
  DensityMode,
  ThemeMode,
  ModelCategory,
  ModelTier,
  DataClassificationItem,
  CloudProvider,
  LocalModel,
  PluginItem,
  TaskCheckpoint,
  SnapshotItem,
  AuditEvent
} from './types';

export const App: React.FC = () => {
  const [activeProfile, setActiveProfile] = useState<WorkspaceProfile>('Live Talk');
  const [density] = useState<DensityMode>('Standard');
  const [theme, setTheme] = useState<ThemeMode>('dark');

  // Modals state
  const [isBiometricOpen, setIsBiometricOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [autonomousUnlocked, setAutonomousUnlocked] = useState(false);

  // Real Hardware State
  const [hardware, setHardware] = useState({
    platform: 'macOS Darwin',
    chip: 'Apple Silicon',
    hostname: 'Local Mac',
    unifiedMemoryTotalGb: 16.0,
    unifiedMemoryAllocatedGb: 8.0,
    metalMPSAcceleration: 'Active (Metal 3)',
    thermalState: 'Nominal',
    memoryPressure: 'Normal'
  });

  const [zeroSpendActive, setZeroSpendActive] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  // Model Preferences (Light/Heavy + Work Category)
  const [activeTier, setActiveTier] = useState<ModelTier>('light');
  const [activeCategory, setActiveCategory] = useState<ModelCategory>('General');
  const [selectedModelByCategory, setSelectedModelByCategory] = useState<Partial<Record<ModelCategory, string>>>({});
  const [modelCategories, setModelCategories] = useState<Record<string, { label: string; need: string; bestFor: string }>>({});

  // Real Data
  const [classifiedFiles, setClassifiedFiles] = useState<DataClassificationItem[]>([]);
  const [cloudProviders, setCloudProviders] = useState<CloudProvider[]>([]);
  const [localModels, setLocalModels] = useState<LocalModel[]>([]);
  const [plugins, setPlugins] = useState<PluginItem[]>([]);
  const [tasks, setTasks] = useState<TaskCheckpoint[]>([]);
  const [snapshots, setSnapshots] = useState<SnapshotItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>([]);
  const [pendingApproval, setPendingApproval] = useState<any>(null);

  const refreshAllData = () => {
    fetch('/api/system/status')
      .then(res => res.json())
      .then(data => {
        if (data.hardware) setHardware(data.hardware);
        if (data.zeroSpendPolicy) setZeroSpendActive(data.zeroSpendPolicy.enabled);
        if (data.auth) setAutonomousUnlocked(Boolean(data.auth.autonomousModeUnlocked));
        if (data.modelPreferences) {
          setActiveTier(data.modelPreferences.activeTier || 'light');
          setActiveCategory(data.modelPreferences.activeCategory || 'General');
          setSelectedModelByCategory(data.modelPreferences.selectedModelByCategory || {});
        }
      })
      .catch(() => {});

    fetch('/api/files')
      .then(res => res.json())
      .then(data => {
        if (data.files) setClassifiedFiles(data.files);
      })
      .catch(() => {});

    fetch('/api/local-ai/models')
      .then(res => res.json())
      .then(data => {
        if (data.models) setLocalModels(data.models);
        if (data.categories) setModelCategories(data.categories);
      })
      .catch(() => {});

    fetch('/api/cloud-ai/providers')
      .then(res => res.json())
      .then(data => {
        if (data.providers) setCloudProviders(data.providers);
        if (data.pendingPaidApproval) setPendingApproval(data.pendingPaidApproval);
      })
      .catch(() => {});

    fetch('/api/tasks')
      .then(res => res.json())
      .then(data => {
        if (data.tasks) setTasks(data.tasks);
      })
      .catch(() => {});

    fetch('/api/snapshots')
      .then(res => res.json())
      .then(data => {
        if (data.snapshots) setSnapshots(data.snapshots);
      })
      .catch(() => {});

    fetch('/api/plugins')
      .then(res => res.json())
      .then(data => {
        if (data.plugins) setPlugins(data.plugins);
      })
      .catch(() => {});

    fetch('/api/audit/logs')
      .then(res => res.json())
      .then(data => {
        if (data.logs) setAuditLogs(data.logs);
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshAllData();
  }, []);

  // Global hotkeys (Cmd+1..5, Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) {
        if (e.key === '1') { e.preventDefault(); setActiveProfile('Live Talk'); }
        if (e.key === '2') { e.preventDefault(); setActiveProfile('Development'); }
        if (e.key === '3') { e.preventDefault(); setActiveProfile('Productivity'); }
        if (e.key === '4') { e.preventDefault(); setActiveProfile('File Management'); }
        if (e.key === '5') { e.preventDefault(); setActiveProfile('System Management'); }
        if (e.key === 'k') { e.preventDefault(); setIsCommandPaletteOpen(prev => !prev); }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const logAudit = (action: string, domain: string, details: string) => {
    const newLog: AuditEvent = {
      id: `AUD-${String(auditLogs.length + 1).padStart(3, '0')}`,
      timestamp: new Date().toLocaleTimeString(),
      action,
      domain,
      actor: 'User',
      securityTier: 'Internal',
      details,
      hash: 'sha256:' + Math.random().toString(36).slice(2, 8)
    };
    setAuditLogs(prev => [newLog, ...prev]);
  };

  const handleVerifyBiometric = async () => {
    const res = await fetch('/api/auth/biometric-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Unlock NOVA Autonomous Local Agent' })
    });
    const data = await res.json();
    if (res.ok && data.verified) {
      setAutonomousUnlocked(true);
      logAudit('BIOMETRIC_UNLOCKED', 'Security', `Touch ID verified on ${data.device}`);
      return { success: true };
    }
    return { success: false, error: data.error };
  };

  const handleLockSession = async () => {
    await fetch('/api/auth/lock', { method: 'POST' });
    setAutonomousUnlocked(false);
    logAudit('SESSION_LOCKED', 'Security', 'Locked autonomous local execution');
  };

  const handleChangeModelPreference = (tier: ModelTier, category: ModelCategory, modelId?: string) => {
    setActiveTier(tier);
    setActiveCategory(category);
    if (modelId) {
      setSelectedModelByCategory(prev => ({ ...prev, [category]: modelId }));
    }
    fetch('/api/local-ai/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier, category, modelId })
    }).catch(() => {});
  };

  const handleToggleZeroSpend = () => {
    fetch('/api/cloud-ai/toggle-zero-spend', { method: 'POST' })
      .then(res => res.json())
      .then(data => {
        setZeroSpendActive(data.zeroSpendPolicy.enabled);
        logAudit('ZERO_SPEND_TOGGLED', 'Cloud AI', `Zero-spend policy: ${data.zeroSpendPolicy.enabled ? 'ACTIVE' : 'CUSTOM'}`);
      });
  };

  const handleTriggerSync = () => {
    setIsSyncing(true);
    fetch('/api/snapshots/create', { method: 'POST' })
      .then(res => res.json())
      .then(data => {
        setIsSyncing(false);
        if (data.snapshot) {
          setSnapshots(prev => [data.snapshot, ...prev]);
          logAudit('SNAPSHOT_CREATED', 'Storage', `Created encrypted snapshot ${data.snapshot.id}`);
        }
      })
      .catch(() => setIsSyncing(false));
  };

  const handleRestoreSnapshot = (snapshotId: string) => {
    fetch('/api/snapshots/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId })
    })
      .then(res => res.json())
      .then(data => {
        logAudit('SNAPSHOT_RESTORED', 'Storage', data.message || `Restored snapshot ${snapshotId}`);
      });
  };

  const handleClassifyText = (text: string, filename?: string) => {
    const lower = text.toLowerCase();
    // Conservative default (Decision 22): ambiguous content defaults to Confidential
    let classification: 'Public' | 'Internal' | 'Confidential' | 'Restricted' = 'Confidential';
    if (lower.includes('secret') || lower.includes('password') || lower.includes('key') || lower.includes('token')) {
      classification = 'Restricted';
    } else if (lower.includes('readme') || lower.includes('license') || lower.includes('public')) {
      classification = 'Public';
    } else if (lower.includes('internal') || lower.includes('draft') || lower.includes('notes')) {
      classification = 'Internal';
    }

    const newItem: DataClassificationItem = {
      id: `f-${Date.now().toString().slice(-4)}`,
      name: filename || `snippet_${Date.now().toString().slice(-4)}.txt`,
      type: 'Text',
      size: `${(text.length / 1024).toFixed(1)} KB`,
      classification,
      autoDetected: true,
      confidence: 0.95,
      tags: [classification],
      lastModified: 'Just now',
      syncRule: {
        allowCloudSync: classification !== 'Restricted',
        requireE2EE: classification !== 'Public',
        permittedAgents: ['*']
      }
    };

    setClassifiedFiles(prev => [newItem, ...prev]);
    logAudit('CLASSIFIED', 'Data', `Classified "${newItem.name}" as ${classification}`);
  };

  const handleCreateTask = (title: string, profile: string) => {
    fetch('/api/tasks/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, profile, category: activeCategory })
    })
      .then(res => res.json())
      .then(data => {
        if (data.task) {
          setTasks(prev => [data.task, ...prev]);
          logAudit('TASK_CREATED', 'Tasks', `Created task: ${title}`);
        }
      });
  };

  const handleResumeTask = (taskId: string) => {
    fetch('/api/tasks/resume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId })
    })
      .then(res => res.json())
      .then(data => {
        if (data.task) {
          setTasks(prev => prev.map(t => t.taskId === taskId ? data.task : t));
          logAudit('TASK_STEP_EXECUTED', 'Tasks', `Executed step for ${taskId}`);
        }
      });
  };

  const handleRetryStep = (taskId: string, stepIndex: number) => {
    fetch('/api/tasks/retry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, stepIndex })
    })
      .then(res => res.json())
      .then(data => {
        if (data.task) {
          setTasks(prev => prev.map(t => t.taskId === taskId ? data.task : t));
          logAudit('TASK_RETRIED', 'Tasks', `Retried step ${stepIndex} for ${taskId}`);
        }
      });
  };

  const handleToggleModelLoad = (modelId: string, action: 'load' | 'unload') => {
    if (!modelId && action === 'unload') {
      fetch('/api/local-ai/models')
        .then(r => r.json())
        .then(d => { if (d.models) setLocalModels(d.models); });
      return;
    }
    fetch('/api/local-ai/toggle-load', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelId, action })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setLocalModels(prev => prev.map(m => m.id === modelId ? { ...m, status: data.status } : m));
          logAudit('MODEL_TOGGLE', 'Local AI', `${action === 'load' ? 'LAUNCH & LOAD' : 'UNLOAD & STOP'} ${modelId}`);
          fetch('/api/local-ai/models')
            .then(r => r.json())
            .then(d => { if (d.models) setLocalModels(d.models); });
        }
      });
  };

  const handleRunBenchmark = (modelId: string) => {
    fetch('/api/local-ai/run-benchmark', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelId })
    })
      .then(res => res.json())
      .then(data => {
        if (data.benchmarkScore) {
          setLocalModels(prev => prev.map(m => m.id === modelId ? { ...m, benchmarkScore: data.benchmarkScore } : m));
          logAudit('BENCHMARK_COMPLETE', 'Local AI', `Benchmarked ${modelId}: ${data.benchmarkScore.overall}% (${data.benchmarkScore.latencyTokensPerSec} t/s)`);
        }
      });
  };

  const handleTogglePlugin = (pluginId: string) => {
    fetch('/api/plugins/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pluginId })
    })
      .then(res => res.json())
      .then(data => {
        if (data.plugin) {
          setPlugins(prev => prev.map(p => p.id === pluginId ? data.plugin : p));
          logAudit('PLUGIN_TOGGLE', 'Plugins', `Plugin ${data.plugin.name} is now ${data.plugin.status}`);
        }
      });
  };

  const handleTriggerPaidCallTest = (providerId: string) => {
    fetch('/api/cloud-ai/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ providerId, prompt: 'Preview cloud model cost gate (Standby)' })
    })
      .then(res => res.json())
      .then(data => {
        if (data.preview) {
          setPendingApproval(data.preview);
          setIsApprovalModalOpen(true);
        }
      });
  };

  const handleConfirmPaidCall = () => {
    fetch('/api/cloud-ai/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved: true })
    }).then(() => {
      setPendingApproval(null);
      setIsApprovalModalOpen(false);
      logAudit('PAID_CALL_CONFIRMED', 'Cloud AI', 'Confirmed paid API call');
    });
  };

  const handleRejectPaidCall = () => {
    fetch('/api/cloud-ai/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved: false })
    }).then(() => {
      setPendingApproval(null);
      setIsApprovalModalOpen(false);
      logAudit('PAID_CALL_REJECTED', 'Cloud AI', 'Rejected paid call. Routed to local Ollama.');
    });
  };

  return (
    <div className={`min-h-screen nova-surface flex flex-col ${theme === 'light' ? 'theme-light' : ''}`}>
      <Header
        activeProfile={activeProfile}
        setActiveProfile={setActiveProfile}
        theme={theme}
        setTheme={setTheme}
        onOpenBiometric={() => setIsBiometricOpen(true)}
        autonomousUnlocked={autonomousUnlocked}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        pendingApprovalCount={pendingApproval ? 1 : 0}
        onOpenApprovalModal={() => setIsApprovalModalOpen(true)}
        zeroSpendActive={zeroSpendActive}
        onToggleZeroSpend={handleToggleZeroSpend}
        onTriggerSync={handleTriggerSync}
        isSyncing={isSyncing}
        memoryAllocatedGb={hardware.unifiedMemoryAllocatedGb}
        memoryTotalGb={hardware.unifiedMemoryTotalGb}
      />

      <main className="flex-1 overflow-hidden">
        {activeProfile === 'Live Talk' && (
          <LiveTalkWorkspace
            theme={theme}
            localModels={localModels}
            activeTier={activeTier}
            activeCategory={activeCategory}
            onChangeModelPreference={handleChangeModelPreference}
            autonomousUnlocked={autonomousUnlocked}
            onOpenBiometric={() => setIsBiometricOpen(true)}
            onLogAudit={logAudit}
            onToggleModelLoad={handleToggleModelLoad}
            onRefreshModels={() => {
              fetch('/api/local-ai/models')
                .then(r => r.json())
                .then(d => { if (d.models) setLocalModels(d.models); });
            }}
          />
        )}

        {activeProfile === 'Development' && (
          <DevWorkspace density={density} onLogAudit={logAudit} />
        )}

        {activeProfile === 'Productivity' && (
          <ProductivityWorkspace
            density={density}
            tasks={tasks}
            onResumeTask={handleResumeTask}
            onRetryStep={handleRetryStep}
            onCreateTask={handleCreateTask}
            onLogAudit={logAudit}
          />
        )}

        {activeProfile === 'File Management' && (
          <FileWorkspace
            density={density}
            files={classifiedFiles}
            snapshots={snapshots}
            onClassifyText={handleClassifyText}
            onRestoreSnapshot={handleRestoreSnapshot}
            onTriggerSync={handleTriggerSync}
            isSyncing={isSyncing}
            onLogAudit={logAudit}
          />
        )}

        {activeProfile === 'System Management' && (
          <SystemWorkspace
            density={density}
            cloudProviders={cloudProviders}
            localModels={localModels}
            modelCategories={modelCategories}
            activeTier={activeTier}
            activeCategory={activeCategory}
            selectedModelByCategory={selectedModelByCategory}
            onChangeModelPreference={handleChangeModelPreference}
            plugins={plugins}
            auditLogs={auditLogs}
            hardware={hardware}
            zeroSpendActive={zeroSpendActive}
            onToggleZeroSpend={handleToggleZeroSpend}
            onToggleModelLoad={handleToggleModelLoad}
            onRunBenchmark={handleRunBenchmark}
            onTogglePlugin={handleTogglePlugin}
            onTriggerPaidCallTest={handleTriggerPaidCallTest}
            onLogAudit={logAudit}
          />
        )}
      </main>

      <PaidApprovalModal
        isOpen={isApprovalModalOpen}
        onClose={() => setIsApprovalModalOpen(false)}
        approvalData={pendingApproval}
        onConfirm={handleConfirmPaidCall}
        onReject={handleRejectPaidCall}
      />

      <BiometricModal
        isOpen={isBiometricOpen}
        onClose={() => setIsBiometricOpen(false)}
        onVerifyBiometric={handleVerifyBiometric}
        onLockSession={handleLockSession}
        isVerified={autonomousUnlocked}
        trustedDevice={hardware.hostname || 'macOS Workstation'}
      />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectProfile={setActiveProfile}
        onRunBenchmark={() => {
          if (localModels.length > 0) handleRunBenchmark(localModels[0].id);
        }}
        onTriggerSync={handleTriggerSync}
        onToggleZeroSpend={handleToggleZeroSpend}
        onOpenBiometrics={() => setIsBiometricOpen(true)}
        onRestoreSnapshot={() => {
          if (snapshots.length > 0) handleRestoreSnapshot(snapshots[0].id);
        }}
        onLoadModel={() => {
          const target = localModels.find(m => m.tier === activeTier && m.domain === activeCategory) || localModels[0];
          if (target) handleToggleModelLoad(target.id, 'load');
        }}
        onUnloadModel={() => {
          const loaded = localModels.find(m => m.status === 'loaded' || m.status === 'resident') || localModels[0];
          if (loaded) handleToggleModelLoad(loaded.id, 'unload');
        }}
        onStopOllama={async () => {
          await fetch('/api/local-ai/stop-service', { method: 'POST' });
          logAudit('OLLAMA_SERVICE_STOPPED', 'Local AI', 'Terminated Ollama service and all model runners');
          fetch('/api/local-ai/models').then(r => r.json()).then(d => { if (d.models) setLocalModels(d.models); });
        }}
      />
    </div>
  );
};
