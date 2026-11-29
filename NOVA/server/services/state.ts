import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { ModelCategory, ModelTier } from './system.ts';

const NOVA_DIR = path.join(process.cwd(), '.nova');
const VAULT_META_FILE = path.join(NOVA_DIR, 'vault-meta.json');
const TASKS_FILE = path.join(NOVA_DIR, 'tasks.json');
const SNAPSHOTS_FILE = path.join(NOVA_DIR, 'snapshots.json');

if (!fs.existsSync(NOVA_DIR)) {
  fs.mkdirSync(NOVA_DIR, { recursive: true });
}

export interface CloudProvider {
  id: string;
  name: string;
  badge: string;
  status: 'standby' | 'connected' | 'rate_limited' | 'degraded' | 'available' | 'offline';
  isAuthorized: boolean;
  isFreeTier: boolean;
  costPer1kInput: number;
  costPer1kOutput: number;
  totalSpent: number;
  latencyMs: number;
  models: string[];
  capabilities: string[];
}

export interface PluginItem {
  id: string;
  name: string;
  category: string;
  version: string;
  status: 'active' | 'sandboxed' | 'paused' | 'disabled';
  health: 'healthy' | 'warning' | 'refreshing_token' | 'error';
  lastHeartbeat: string;
  isolation: string;
  resourceLimits: { cpu: string; memory: string };
  grantedCapabilities: string[];
  requiresApprovalForChanges: boolean;
}

export interface TaskCheckpoint {
  taskId: string;
  title: string;
  status: 'running' | 'completed' | 'checkpointed' | 'failed' | 'awaiting_approval';
  profile: string;
  currentStep: number;
  totalSteps: number;
  steps: {
    index: number;
    name: string;
    agent: string;
    model: string;
    status: 'completed' | 'active' | 'pending' | 'failed';
    outputPreview?: string;
  }[];
  lastCheckpointTime: string;
  canResume: boolean;
  recoveryTries: number;
}

export interface SnapshotItem {
  id: string;
  timestamp: string;
  type: 'daily' | 'monthly' | 'differential';
  sizeMb: number;
  checksum: string;
  filesCount: number;
  status: 'verified';
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  action: string;
  domain: string;
  actor: string;
  securityTier: 'Public' | 'Internal' | 'Confidential' | 'Restricted';
  details: string;
  hash: string;
}

class NovaState {
  auth = {
    isAuthenticated: false,
    autonomousModeUnlocked: false,
    biometricsEnrolled: true,
    passkeyId: 'macos-touchid-lacontext',
    trustedDevice: os.hostname(),
    recoveryKeySet: true,
    verifiedAt: null as string | null,
    sessionExpires: new Date(Date.now() + 24 * 3600 * 1000).toISOString()
  };

  modelPreferences = {
    activeTier: 'light' as ModelTier,
    activeCategory: 'General' as ModelCategory,
    selectedModelByCategory: {} as Partial<Record<ModelCategory, string>>
  };

  keychain: Record<string, { service: string; account: string; masked: string; lastUpdated: string }> = {};

  zeroSpendPolicy = {
    enabled: true,
    budgetCapUsd: 0.00,
    currentSpendUsd: 0.00,
    preventUnapprovedPaidCalls: true
  };

  // Cloud providers kept on Standby for future subscriptions (Zero-Spend $0.00 default)
  cloudProviders: CloudProvider[] = [
    {
      id: 'anthropic',
      name: 'Anthropic Claude',
      badge: 'Standby (Future Subscription)',
      status: 'standby',
      isAuthorized: false,
      isFreeTier: false,
      costPer1kInput: 0.003,
      costPer1kOutput: 0.015,
      totalSpent: 0.00,
      latencyMs: 310,
      models: ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'],
      capabilities: ['Coding', 'Reasoning', 'Vision']
    },
    {
      id: 'openai',
      name: 'OpenAI GPT-4o',
      badge: 'Standby (Future Subscription)',
      status: 'standby',
      isAuthorized: false,
      isFreeTier: false,
      costPer1kInput: 0.0025,
      costPer1kOutput: 0.010,
      totalSpent: 0.00,
      latencyMs: 290,
      models: ['gpt-4o', 'gpt-4o-mini'],
      capabilities: ['General Intelligence', 'Code Synthesis']
    },
    {
      id: 'gemini',
      name: 'Google Gemini',
      badge: 'Standby (Free Tier Ready)',
      status: 'standby',
      isAuthorized: false,
      isFreeTier: true,
      costPer1kInput: 0.000,
      costPer1kOutput: 0.000,
      totalSpent: 0.00,
      latencyMs: 260,
      models: ['gemini-2.5-flash', 'gemini-2.5-pro'],
      capabilities: ['Long Context', 'Multimodal']
    },
    {
      id: 'groq',
      name: 'Groq Cloud',
      badge: 'Standby (Free Tier Ready)',
      status: 'standby',
      isAuthorized: false,
      isFreeTier: true,
      costPer1kInput: 0.000,
      costPer1kOutput: 0.000,
      totalSpent: 0.00,
      latencyMs: 78,
      models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
      capabilities: ['Low Latency', 'Fast Reasoning']
    }
  ];

  plugins: PluginItem[] = [
    {
      id: 'plugin-terminal',
      name: 'macOS Native Terminal Connector',
      category: 'System Execution',
      version: '1.1.0',
      status: 'active',
      health: 'healthy',
      lastHeartbeat: 'Live',
      isolation: 'Biometric-Gated Local Shell',
      resourceLimits: { cpu: '50% max', memory: '1024 MB' },
      grantedCapabilities: ['sh:execute:workspace'],
      requiresApprovalForChanges: true
    },
    {
      id: 'plugin-ollama',
      name: 'Ollama Local Inference Engine',
      category: 'Local AI',
      version: '1.1.0',
      status: 'active',
      health: 'healthy',
      lastHeartbeat: 'Live',
      isolation: 'Localhost Loopback (11434)',
      resourceLimits: { cpu: 'Apple Silicon UMA', memory: 'Dynamic' },
      grantedCapabilities: ['ollama:chat', 'ollama:load', 'ollama:benchmark'],
      requiresApprovalForChanges: false
    },
    {
      id: 'plugin-neural-voice',
      name: 'Expressive Neural Voice Pipeline',
      category: 'Live Talk',
      version: '1.0.0',
      status: 'active',
      health: 'healthy',
      lastHeartbeat: 'Live',
      isolation: 'Audio Synthesis Stream',
      resourceLimits: { cpu: '15% max', memory: '256 MB' },
      grantedCapabilities: ['tts:synthesize', 'stt:listen'],
      requiresApprovalForChanges: false
    },
    {
      id: 'plugin-git',
      name: 'Git Version DAG Connector',
      category: 'Developer Tools',
      version: '1.0.0',
      status: 'active',
      health: 'healthy',
      lastHeartbeat: 'Live',
      isolation: 'Local Process',
      resourceLimits: { cpu: '10% max', memory: '128 MB' },
      grantedCapabilities: ['git:status', 'git:log'],
      requiresApprovalForChanges: false
    }
  ];

  tasks: TaskCheckpoint[] = [];
  snapshots: SnapshotItem[] = [];
  auditLogs: AuditEvent[] = [];
  conversationHistory: { role: 'user' | 'assistant'; content: string; timestamp: string; model?: string; shape?: string }[] = [];
  pendingPaidApproval: any = null;

  constructor() {
    this.loadPersistedState();
    if (this.auditLogs.length === 0) {
      this.logAudit('SYSTEM_INITIALIZED', 'Runtime', 'NOVA Core', 'Public', 'NOVA local runtime online (Zero-Spend $0.00 default).');
    }
  }

  loadPersistedState() {
    try {
      if (fs.existsSync(VAULT_META_FILE)) {
        this.keychain = JSON.parse(fs.readFileSync(VAULT_META_FILE, 'utf-8'));
      }
      if (fs.existsSync(TASKS_FILE)) {
        this.tasks = JSON.parse(fs.readFileSync(TASKS_FILE, 'utf-8'));
      }
      if (fs.existsSync(SNAPSHOTS_FILE)) {
        this.snapshots = JSON.parse(fs.readFileSync(SNAPSHOTS_FILE, 'utf-8'));
      }
    } catch {}
  }

  saveTasks() {
    try {
      fs.writeFileSync(TASKS_FILE, JSON.stringify(this.tasks, null, 2));
    } catch {}
  }

  saveSnapshots() {
    // Decision 8: Enforce 30 daily + 12 monthly retention
    const daily = this.snapshots.filter(s => s.type === 'daily').slice(0, 30);
    const monthly = this.snapshots.filter(s => s.type === 'monthly').slice(0, 12);
    const other = this.snapshots.filter(s => s.type === 'differential').slice(0, 15);
    this.snapshots = [...daily, ...monthly, ...other];
    try {
      fs.writeFileSync(SNAPSHOTS_FILE, JSON.stringify(this.snapshots, null, 2));
    } catch {}
  }

  saveVault() {
    try {
      fs.writeFileSync(VAULT_META_FILE, JSON.stringify(this.keychain, null, 2));
    } catch {}
  }

  logAudit(action: string, domain: string, actor: string, securityTier: AuditEvent['securityTier'], details: string) {
    const hash = 'sha256:' + crypto.createHash('sha256').update(Date.now() + action + details).digest('hex').slice(0, 10);
    const event: AuditEvent = {
      id: `AUD-${String(this.auditLogs.length + 1).padStart(3, '0')}`,
      timestamp: new Date().toLocaleTimeString(),
      action,
      domain,
      actor,
      securityTier,
      details,
      hash
    };
    this.auditLogs.unshift(event);
    if (this.auditLogs.length > 80) this.auditLogs.pop();
    return event;
  }
}

export const novaState = new NovaState();
