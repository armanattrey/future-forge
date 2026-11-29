export type WorkspaceProfile = 'Live Talk' | 'Development' | 'Productivity' | 'File Management' | 'System Management';

export type DensityMode = 'Compact' | 'Standard' | 'Spacious';

export type ThemeMode = 'dark' | 'light';

export type ModelCategory = 'Coding' | 'Reasoning' | 'General' | 'Vision' | 'Embeddings' | 'Lightweight';

export type ModelTier = 'light' | 'heavy';

export type ParticleShape =
  | 'circle'
  | 'triangle'
  | 'square'
  | 'star'
  | 'umbrella'
  | 'human'
  | 'human_male'
  | 'human_female'
  | 'spiderman'
  | 'heart'
  | 'saturn'
  | 'atom'
  | 'infinity'
  | 'galaxy'
  | string;

export interface ParticleInspectorStats {
  totalParticles: number;
  activeShape: string;
  fps: number;
  centroidX: number;
  centroidY: number;
  dispersion: number;
  interactionMode: 'repel' | 'attract' | 'vortex' | 'gravity' | 'scatter';
  colorTheme: 'auto' | 'solar' | 'spiderman' | 'cyber' | 'plasma' | 'matrix';
  isMorphing: boolean;
}

export interface NeuralVoiceOption {
  id: string;
  name: string;
  gender: 'Female' | 'Male';
  accent: string;
  style: string;
}

export interface DataClassificationItem {
  id: string;
  name: string;
  path?: string;
  isDirectory?: boolean;
  type: string;
  size: string;
  classification: 'Public' | 'Internal' | 'Confidential' | 'Restricted';
  autoDetected: boolean;
  confidence: number;
  tags: string[];
  lastModified: string;
  syncRule: {
    allowCloudSync: boolean;
    requireE2EE: boolean;
    permittedAgents: string[];
  };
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

export interface LocalModel {
  id: string;
  name: string;
  type: 'Primary' | 'Specialist';
  tier: ModelTier;
  domain: ModelCategory;
  recommendedFor: string;
  parameterSize?: string;
  sizeGb: number;
  vramUsageGb: number;
  status: 'resident' | 'loaded' | 'idle' | 'unloaded';
  lastUsed: string;
  license: string;
  licenseCompliant: boolean;
  signatureVerified: boolean;
  sha256: string;
  benchmarkScore: {
    overall: number;
    reasoning: number;
    coding: number;
    instructionFollowing: number;
    latencyTokensPerSec: number;
    memoryEfficiency: number;
    reliability: number;
  };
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
