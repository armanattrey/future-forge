import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { novaState } from './services/state.ts';
import {
  CATEGORY_DESCRIPTIONS,
  type ModelCategory,
  type ModelTier,
  createEncryptedSnapshot,
  deleteSecureCredential,
  getRealFiles,
  getRealGitCommits,
  getRealHardware,
  getRealLocalModels,
  getRunningOllamaModels,
  readRealFile,
  restoreEncryptedSnapshot,
  runOllamaChat,
  runRealOllamaBenchmark,
  runRealShellCommand,
  saveRealFile,
  storeSecureCredential,
  toggleOllamaModel,
  ensureOllamaRunning,
  stopOllamaService,
  scanRunningOllamaModels,
  runFreeCloudChat,
  executeMacScreenCommand,
  verifyMacBiometrics
} from './services/system.ts';
import { NEURAL_VOICES, synthesizeNeuralSpeech } from './services/tts.ts';

const app = express();
const PORT = process.env.PORT || 4001;

app.use(cors());
app.use(express.json({ limit: '4mb' }));

export type ParticleShape = string;

/**
 * Safely computes elementary arithmetic expression e.g. "1 + 1", "25 * 4", "10 / 2", "7 - 3".
 */
export function tryEvaluateMath(expr: string): string | null {
  try {
    const sanitized = expr.replace(/[x×]/gi, '*').replace(/[÷]/g, '/').replace(/[^0-9\+\-\*\/\.\s\(\)]/g, '');
    if (!sanitized.trim() || !/\d/.test(sanitized)) return null;
    if (/[\;\{\}\[\]\=]/.test(sanitized)) return null;
    const fn = new Function(`"use strict"; return (${sanitized});`);
    const val = fn();
    if (typeof val === 'number' && !isNaN(val) && isFinite(val)) {
      const rounded = Number.isInteger(val) ? val : +val.toFixed(3);
      return `${expr.trim()} = ${rounded}`;
    }
  } catch {
    // not valid math
  }
  return null;
}

/**
 * Universal Particle Inspector detector.
 * Detects real-time shape morph commands, math visual requests (e.g. 1+1=2),
 * iconic symbols (Spider-Man mask, Saturn, Atom, Heart, Galaxy), or arbitrary visuals.
 */
export function detectRequestedShape(input: string): string | null {
  const lower = input.toLowerCase().trim();

  // 1. Math calculation & visual display (e.g. "what is 1 + 1", "show me 1 + 1", "1 + 1", "25 * 4")
  const mathRegex = /(?:what(?:'s|\s+is)?|calculate|show\s+(?:me\s+)?|solve)?\s*(\b\d+(?:\.\d+)?\s*[\+\-\*\/\^x×÷]\s*\d+(?:\.\d+)?(?:\s*[\+\-\*\/\^x×÷]\s*\d+(?:\.\d+)?)*\b)/i;
  const mathMatch = lower.match(mathRegex);
  if (mathMatch && mathMatch[1]) {
    const evaluated = tryEvaluateMath(mathMatch[1]);
    if (evaluated) return `math:${evaluated}`;
  }

  // 2. Spider-Man mask detection
  if (/\b(spider-?man|spidey)\b/i.test(lower)) {
    return 'spiderman';
  }

  // 3. Iconic Visual Presets
  if (/\b(saturn|planet)\b/.test(lower)) return 'saturn';
  if (/\b(atom|quantum)\b/.test(lower)) return 'atom';
  if (/\b(infinity|lemniscate|infinite)\b/.test(lower)) return 'infinity';
  if (/\b(heart|love|cardioid)\b/.test(lower)) return 'heart';
  if (/\b(galaxy|spiral|vortex)\b/.test(lower)) return 'galaxy';
  if (/\b(umbrella|parasol)\b/.test(lower)) return 'umbrella';
  if (/\b(star|pentagram)\b/.test(lower)) return 'star';
  if (/\b(triangle|pyramid)\b/.test(lower)) return 'triangle';
  if (/\b(square|cube|box)\b/.test(lower)) return 'square';
  if (/\b(female|woman|girl|lady)\b/.test(lower) && /\b(shape|form|human|person|silhouette|look|turn|be|become)\b/.test(lower)) {
    return 'human_female';
  }
  if (/\b(male|man|boy|guy)\b/.test(lower) && /\b(shape|form|human|person|silhouette|look|turn|be|become)\b/.test(lower)) {
    return 'human_male';
  }
  if (/\b(human|person|silhouette|body|figure)\b/.test(lower)) return 'human';
  if (/\b(circle|orb|sphere|ball|default shape|reset shape)\b/.test(lower)) return 'circle';

  // 4. Arbitrary visual morphing commands ("morph into <X>", "become <X>", "draw <X>", "show me <X>")
  const morphMatch = lower.match(/(?:morph|change|shift|turn|transform|draw|show\s+me|take\s+(?:on|the)?\s*(?:form|shape)?\s*(?:of)?)\s+(?:into\s+|a\s+|an\s+|the\s+)?([a-zA-Z0-9\s\+\-\*\/=]+?)(?:\s+shape|\s+form|\s+now|\.|$)/i);
  if (morphMatch && morphMatch[1]) {
    const rawTarget = morphMatch[1].trim();
    if (rawTarget && !['it', 'this', 'that', 'shape', 'form', 'me', 'model'].includes(rawTarget)) {
      return `custom:${rawTarget.toUpperCase()}`;
    }
  }

  return null;
}

export type ModelCommandAction = 'load' | 'unload' | 'stop_ollama';

export interface ModelCommandResult {
  action: ModelCommandAction;
  targetModelName?: string;
}

/**
 * Detects voice or text commands to load, unload, stop, or manage Ollama models.
 */
export function detectModelCommand(input: string): ModelCommandResult | null {
  const lower = input.trim().toLowerCase();

  // Stop Ollama service entirely
  if (/\b(?:stop|kill|shutdown|shut down|quit|exit)\s+ollama\b/i.test(lower)) {
    return { action: 'stop_ollama' };
  }

  // Load / Launch model
  // Matches "load", "load model", "launch model", "load qwen", "start model", "spin up model"
  const isLoad = /^(?:please\s+)?(?:launch\s+and\s+load|launch|load|start|spin\s+up)\b/i.test(lower) ||
                 /\b(?:load|launch)\s+(?:the\s+)?(?:ollama\s+)?model\b/i.test(lower);

  if (isLoad) {
    const match = lower.match(/(?:launch and load|launch|load|start|spin up)(?:\s+the)?(?:\s+ollama)?(?:\s+model)?(?:\s+([a-zA-Z0-9_\-\.:]+))?/i);
    let target = match?.[1]?.trim();
    if (target && ['now', 'up', 'please', 'fast', 'here', 'model', 'the', 'it', 'ollama'].includes(target)) {
      target = undefined;
    }
    return { action: 'load', targetModelName: target };
  }

  // Unload / Stop model
  // Matches "unload", "unload model", "stop model", "stop qwen", "kill model", "evict model"
  const isUnload = /^(?:please\s+)?(?:unload|stop|kill|evict|shut\s+down|spin\s+down)\b/i.test(lower) ||
                   /\b(?:unload|stop)\s+(?:the\s+)?(?:ollama\s+)?model\b/i.test(lower);

  if (isUnload) {
    const match = lower.match(/(?:unload|stop|kill|evict|shut down|spin down)(?:\s+the)?(?:\s+ollama)?(?:\s+model)?(?:\s+([a-zA-Z0-9_\-\.:]+))?/i);
    let target = match?.[1]?.trim();
    if (target && ['now', 'please', 'down', 'here', 'model', 'the', 'it', 'ollama'].includes(target)) {
      target = undefined;
    }
    return { action: 'unload', targetModelName: target };
  }

  return null;
}

/**
 * Selects the best installed Ollama model based on requested work category and light/heavy tier.
 */
async function pickBestLocalModel(preferredCategory?: ModelCategory, preferredTier?: ModelTier, explicitModel?: string) {
  const models = await getRealLocalModels();
  if (models.length === 0) return null;

  if (explicitModel && models.some(m => m.id === explicitModel)) {
    return models.find(m => m.id === explicitModel)!;
  }

  const category = preferredCategory || novaState.modelPreferences.activeCategory;
  const tier = preferredTier || novaState.modelPreferences.activeTier;

  const pinned = novaState.modelPreferences.selectedModelByCategory[category];
  if (pinned && models.some(m => m.id === pinned)) {
    return models.find(m => m.id === pinned)!;
  }

  const exactMatch = models.find(m => m.domain === category && m.tier === tier);
  if (exactMatch) return exactMatch;

  const categoryMatch = models.find(m => m.domain === category);
  if (categoryMatch) return categoryMatch;

  const tierMatch = models.find(m => m.tier === tier);
  if (tierMatch) return tierMatch;

  return models[0];
}

// 1. Hardware & System Status
app.get('/api/system/status', (req, res) => {
  const hardware = getRealHardware();
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    hosting: {
      architecture: 'Local-First Mac Runtime',
      runtime: `Local Mac (${hardware.chip})`,
      cloudInfrastructure: 'Standby (Zero-Spend Default)'
    },
    hardware,
    zeroSpendPolicy: novaState.zeroSpendPolicy,
    modelPreferences: novaState.modelPreferences,
    auth: {
      isAuthenticated: novaState.auth.isAuthenticated,
      autonomousModeUnlocked: novaState.auth.autonomousModeUnlocked,
      biometricsActive: novaState.auth.biometricsEnrolled,
      trustedDevice: hardware.hostname,
      verifiedAt: novaState.auth.verifiedAt
    }
  });
});

// 1b. Real macOS Biometric Verification (Unlocks Autonomous Local Execution)
app.post('/api/auth/biometric-verify', async (req, res) => {
  const reason = req.body?.reason || 'Unlock NOVA Autonomous Local Execution';
  const result = await verifyMacBiometrics(reason);
  if (result.verified) {
    novaState.auth.isAuthenticated = true;
    novaState.auth.autonomousModeUnlocked = true;
    novaState.auth.trustedDevice = result.device;
    novaState.auth.verifiedAt = new Date().toISOString();
    novaState.logAudit('BIOMETRIC_UNLOCKED', 'Security', 'User', 'Restricted', `Touch ID / LocalAuth verified on ${result.device}. Autonomous local execution unlocked.`);
    res.json({ success: true, ...result, auth: novaState.auth });
  } else {
    novaState.logAudit('BIOMETRIC_FAILED', 'Security', 'User', 'Restricted', `Biometric verification failed: ${result.error}`);
    res.status(401).json({ success: false, ...result, auth: novaState.auth });
  }
});

app.post('/api/auth/lock', (req, res) => {
  novaState.auth.isAuthenticated = false;
  novaState.auth.autonomousModeUnlocked = false;
  novaState.logAudit('SESSION_LOCKED', 'Security', 'User', 'Restricted', 'Locked autonomous local execution.');
  res.json({ success: true, auth: novaState.auth });
});

// 2. Real Files in Workspace (Supports Nested Folders)
app.get('/api/files', (req, res) => {
  const subPath = typeof req.query.path === 'string' ? req.query.path : '';
  const files = getRealFiles(subPath);
  res.json({ path: subPath, files });
});

app.get('/api/files/content', (req, res) => {
  const filename = req.query.filename as string;
  if (!filename) return res.status(400).json({ error: 'Filename required' });
  const content = readRealFile(filename);
  res.json({ filename, content });
});

app.post('/api/files/save', (req, res) => {
  const { filename, content } = req.body;
  if (!filename || content === undefined) return res.status(400).json({ error: 'Filename and content required' });
  const success = saveRealFile(filename, content);
  if (success) {
    novaState.logAudit('FILE_SAVED', 'Storage', 'Editor', 'Internal', `Saved ${filename} to disk.`);
    res.json({ success: true });
  } else {
    res.status(500).json({ error: 'Failed to write file' });
  }
});

// 3. Real Git Commits
app.get('/api/git/commits', async (req, res) => {
  const commits = await getRealGitCommits();
  res.json({ commits });
});

// 4. Real Terminal Command Execution (Autonomous Local Execution)
app.post('/api/terminal/execute', async (req, res) => {
  const { command } = req.body;
  if (!command || typeof command !== 'string') return res.status(400).json({ error: 'Command required' });
  const output = await runRealShellCommand(command);
  novaState.logAudit('COMMAND_EXECUTED', 'Terminal', 'User', 'Internal', `Command: ${command.slice(0, 60)}`);
  res.json({ command, output, autonomousUnlocked: novaState.auth.autonomousModeUnlocked });
});

// 5. Real Local Models (Ollama Integration + Light/Heavy & Work Categories)
app.get('/api/local-ai/models', async (req, res) => {
  const hardware = getRealHardware();
  const models = await getRealLocalModels();
  res.json({
    hardware,
    models,
    categories: CATEGORY_DESCRIPTIONS,
    preferences: novaState.modelPreferences
  });
});

app.post('/api/local-ai/mode', (req, res) => {
  const { tier, category, modelId } = req.body as { tier?: ModelTier; category?: ModelCategory; modelId?: string };
  if (tier === 'light' || tier === 'heavy') {
    novaState.modelPreferences.activeTier = tier;
  }
  if (category && category in CATEGORY_DESCRIPTIONS) {
    novaState.modelPreferences.activeCategory = category;
    if (modelId) {
      novaState.modelPreferences.selectedModelByCategory[category] = modelId;
    }
  }
  novaState.logAudit(
    'MODEL_PREFERENCE_UPDATED',
    'Local AI',
    'User',
    'Internal',
    `Tier: ${novaState.modelPreferences.activeTier.toUpperCase()} | Category: ${novaState.modelPreferences.activeCategory}${modelId ? ` | Model: ${modelId}` : ''}`
  );
  res.json({ success: true, preferences: novaState.modelPreferences });
});

app.post('/api/local-ai/toggle-load', async (req, res) => {
  const { modelId, action } = req.body;
  if (!modelId || (action !== 'load' && action !== 'unload')) {
    return res.status(400).json({ error: 'Valid modelId and action (load/unload) required' });
  }
  const result = await toggleOllamaModel(modelId, action);
  novaState.logAudit('MODEL_STATE_CHANGED', 'Local AI', 'User', 'Internal', `${action.toUpperCase()} ${modelId} (${result.success ? 'OK' : result.error})`);
  res.json({ ...result, modelId });
});

app.post('/api/local-ai/stop-service', async (req, res) => {
  const result = await stopOllamaService();
  novaState.logAudit('OLLAMA_SERVICE_STOPPED', 'Local AI', 'User', 'Internal', result.message);
  res.json(result);
});

app.get('/api/local-ai/scan-running', async (req, res) => {
  const running = await scanRunningOllamaModels();
  res.json({ running, count: running.length, totalVramGb: +running.reduce((acc, m) => acc + m.vramGb, 0).toFixed(2) });
});

app.post('/api/local-ai/stop-all', async (req, res) => {
  const running = await scanRunningOllamaModels();
  for (const m of running) {
    await toggleOllamaModel(m.id, 'unload');
  }
  novaState.logAudit('ALL_MODELS_STOPPED', 'Local AI', 'User', 'Internal', `Stopped ${running.length} running Ollama model(s) and freed VRAM.`);
  res.json({ success: true, stoppedCount: running.length, stoppedModels: running.map(m => m.id) });
});

app.post('/api/local-ai/run-benchmark', async (req, res) => {
  const { modelId } = req.body;
  const models = await getRealLocalModels();
  const target = modelId || models[0]?.id;
  if (!target) {
    return res.status(404).json({ error: 'No local Ollama models detected. Start Ollama and pull a model first.' });
  }
  const scores = await runRealOllamaBenchmark(target);
  novaState.logAudit('BENCHMARK_EXECUTED', 'Model Quality', 'BenchmarkRunner', 'Internal', `Benchmarked ${target}: ${scores.overall}% (${scores.latencyTokensPerSec} t/s)`);
  res.json({ success: true, modelId: target, benchmarkScore: scores });
});

// 5b. Live Talk Agent (Natural Conversation + Real-Time Solar Particle Shape Control)
app.post('/api/agent/talk', async (req, res) => {
  const { message, category, tier, modelId, currentShape } = req.body as {
    message: string;
    category?: ModelCategory;
    tier?: ModelTier;
    modelId?: string;
    currentShape?: ParticleShape;
  };

  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Message required' });
  }

  const detectedShape = detectRequestedShape(message);
  const activeShape: ParticleShape = detectedShape || currentShape || 'circle';

  // If the user explicitly asks to run a shell command with prefix "run:" and biometric autonomous mode is unlocked
  let actionOutput: string | null = null;
  const runMatch = message.match(/^(?:run|execute)\s+(?:command|shell)?\s*[:\-]?\s*`?(.+?)`?$/i);
  if (runMatch && runMatch[1]) {
    if (novaState.auth.autonomousModeUnlocked) {
      actionOutput = await runRealShellCommand(runMatch[1].trim());
      novaState.logAudit('AGENT_AUTONOMOUS_EXEC', 'Agent', 'NOVA', 'Internal', `Executed: ${runMatch[1].trim().slice(0, 60)}`);
    } else {
      return res.json({
        reply: 'Autonomous local command execution is currently locked. Verify with Touch ID in the top bar so I can run commands directly on your Mac.',
        shape: activeShape,
        modelUsed: 'NOVA Policy Gate',
        tier: tier || novaState.modelPreferences.activeTier,
        requiresBiometric: true
      });
    }
  }

  // Natural language command to load, launch, unload, or stop Ollama models
  const modelCmd = detectModelCommand(message);
  if (modelCmd) {
    if (modelCmd.action === 'load') {
      await ensureOllamaRunning();
      const models = await getRealLocalModels();
      if (models.length === 0) {
        return res.json({
          reply: 'I launched Ollama, but no models are installed locally. Run "ollama pull qwen2.5-coder:1.5b" to download your first model.',
          shape: activeShape,
          modelUsed: 'Ollama Core',
          tier: tier || novaState.modelPreferences.activeTier,
          action: 'load',
          status: 'unloaded'
        });
      }

      let target = models[0];
      if (modelCmd.targetModelName) {
        const matched = models.find(m => m.id.toLowerCase().includes(modelCmd.targetModelName!.toLowerCase()));
        if (matched) target = matched;
      } else {
        const best = await pickBestLocalModel(category, tier, modelId);
        if (best) target = best;
      }

      const toggleResult = await toggleOllamaModel(target.id, 'load');
      const reply = toggleResult.success
        ? `Ollama has been launched and I have loaded ${target.name} (${target.parameterSize || target.sizeGb + ' GB'}) into memory. It is running on GPU and ready for instant inference.`
        : `Ollama is running, but loading ${target.name} encountered an error: ${toggleResult.error}`;

      novaState.logAudit('MODEL_LOADED', 'Local AI', 'User Voice/Command', 'Internal', `Loaded ${target.id} into VRAM (${toggleResult.success ? 'Success' : toggleResult.error})`);

      return res.json({
        reply,
        shape: activeShape,
        modelUsed: target.id,
        tier: target.tier,
        domain: target.domain,
        action: 'load',
        status: toggleResult.status,
        loadedModelId: target.id
      });
    }

    if (modelCmd.action === 'unload') {
      const running = await getRunningOllamaModels();
      const models = await getRealLocalModels();

      let targetIds: string[] = [];
      if (modelCmd.targetModelName) {
        const matched = models.find(m => m.id.toLowerCase().includes(modelCmd.targetModelName!.toLowerCase()));
        if (matched) targetIds.push(matched.id);
        else targetIds.push(modelCmd.targetModelName);
      } else if (running.size > 0) {
        targetIds = Array.from(running.keys());
      } else {
        const best = await pickBestLocalModel(category, tier, modelId);
        if (best) targetIds.push(best.id);
      }

      if (targetIds.length === 0) {
        return res.json({
          reply: 'No Ollama models are currently loaded in VRAM.',
          shape: activeShape,
          modelUsed: 'Ollama Core',
          tier: tier || novaState.modelPreferences.activeTier,
          action: 'unload',
          status: 'unloaded'
        });
      }

      for (const tid of targetIds) {
        await toggleOllamaModel(tid, 'unload');
        novaState.logAudit('MODEL_UNLOADED_AND_STOPPED', 'Local AI', 'User Voice/Command', 'Internal', `Unloaded and stopped ${tid}`);
      }

      const modelNames = targetIds.join(', ');
      const reply = `I have unloaded ${modelNames} and stopped the model process immediately. All GPU VRAM and memory have been completely freed.`;

      return res.json({
        reply,
        shape: activeShape,
        modelUsed: targetIds[0],
        tier: tier || novaState.modelPreferences.activeTier,
        action: 'unload',
        status: 'unloaded',
        unloadedModelIds: targetIds
      });
    }

    if (modelCmd.action === 'stop_ollama') {
      const result = await stopOllamaService();
      const reply = result.success
        ? 'All models have been unloaded and the Ollama background service has been completely shut down.'
        : `Could not shut down Ollama service: ${result.message}`;

      novaState.logAudit('OLLAMA_SERVICE_STOPPED', 'Local AI', 'User Voice/Command', 'Internal', reply);

      return res.json({
        reply,
        shape: activeShape,
        modelUsed: 'Ollama Core',
        tier: tier || novaState.modelPreferences.activeTier,
        action: 'stop_ollama',
        status: 'unloaded'
      });
    }
  }

  // Scan active running models in VRAM via voice/text
  if (/\b(scan|check|list|show)\s+(?:the\s+)?(?:active|running|loaded)\s+(?:ollama\s+)?models?\b/i.test(message)) {
    const running = await scanRunningOllamaModels();
    const reply = running.length === 0
      ? 'I scanned Ollama VRAM and no models are currently running. Your GPU memory is 100% free.'
      : `I found ${running.length} active model(s) in VRAM: ${running.map(m => `${m.name} (${m.vramGb} GB)`).join(', ')}. Say "unload model" or click Turn Off to stop them immediately.`;
    novaState.logAudit('MODEL_SCAN', 'Local AI', 'User Voice/Command', 'Internal', `Scanned active models: ${running.length} running`);
    return res.json({
      reply,
      shape: activeShape,
      modelUsed: 'VRAM Scanner',
      tier: tier || novaState.modelPreferences.activeTier,
      runningModels: running,
      action: 'scan'
    });
  }

  // Mac Screen & Browser Automation (Chrome, YouTube playback, App launch, Volume)
  const macAction = await executeMacScreenCommand(message);
  if (macAction.handled) {
    novaState.logAudit(macAction.action || 'MAC_SCREEN_ACTION', 'Automation', 'NOVA Mac Control', 'Internal', macAction.details || message);
    novaState.conversationHistory.push(
      { role: 'user', content: message, timestamp: new Date().toLocaleTimeString(), shape: activeShape },
      { role: 'assistant', content: macAction.reply || 'Executed on your Mac.', timestamp: new Date().toLocaleTimeString(), model: 'macOS Screen Controller', shape: activeShape }
    );
    return res.json({
      reply: macAction.reply,
      shape: activeShape,
      modelUsed: 'macOS Screen Controller',
      tier: tier || novaState.modelPreferences.activeTier,
      domain: 'System Execution',
      action: macAction.action,
      details: macAction.details
    });
  }

  // Instant zero-latency visual morphing and math calculation response
  if (detectedShape) {
    let reply = `Shifting my particle form into ${detectedShape.replace('_', ' ')} now.`;
    if (detectedShape.startsWith('math:')) {
      reply = `Here is ${detectedShape.replace('math:', '')}. I have inspected the particle canvas and realigned all particles to display the equation in glowing typography on your screen.`;
    } else if (detectedShape === 'spiderman') {
      reply = `Morphing into the Spider-Man mask now. The particle inspector has reconstructed the particles to form the mask contour, white lens eyes, and spider-web radials.`;
    } else if (detectedShape === 'saturn') {
      reply = `Taking the shape of Saturn. Particles have assembled into the central planet sphere and tilted orbital rings.`;
    } else if (detectedShape === 'atom') {
      reply = `Morphing into an atomic quantum structure with a central nucleus and three intersecting orbital rings.`;
    } else if (detectedShape === 'infinity') {
      reply = `Shifting particles into the lemniscate infinity symbol.`;
    } else if (detectedShape === 'heart') {
      reply = `Morphing particles into a cardioid heart contour.`;
    } else if (detectedShape === 'galaxy') {
      reply = `Forming a triple-arm logarithmic spiral galaxy with rotating core dust.`;
    }

    novaState.conversationHistory.push(
      { role: 'user', content: message, timestamp: new Date().toLocaleTimeString(), shape: activeShape },
      { role: 'assistant', content: reply, timestamp: new Date().toLocaleTimeString(), model: 'Universal Particle Inspector', shape: activeShape }
    );
    novaState.logAudit('PARTICLE_VISUAL_MORPH', 'Visuals', 'ParticleInspector', 'Internal', `Morphed to ${detectedShape}`);

    return res.json({
      reply,
      shape: activeShape,
      modelUsed: 'Universal Particle Inspector',
      tier: tier || novaState.modelPreferences.activeTier,
      domain: 'Vision',
      actionOutput
    });
  }

  const shapeInstruction = detectedShape
    ? detectedShape.startsWith('math:')
      ? `The user asked to see math: "${detectedShape.replace('math:', '')}". State the result and announce naturally that your particle inspector has configured the particles on screen into the equation "${detectedShape.replace('math:', '')}".`
      : detectedShape === 'spiderman'
      ? `The user asked you to become or take the shape of the Spider-Man mask. Acknowledge with warmth that your particle inspector has remapped the particles into Spider-Man's iconic mask with white glowing eyes and web contours.`
      : `The user just asked your solar particle visualizer to morph into "${detectedShape.replace('_', ' ')}". Acknowledge the transformation naturally in your reply.`
    : `Your current visual particle form is "${activeShape.replace('_', ' ')}".`;

  const systemPrompt = [
    'You are NOVA, a warm, articulate, emotionally aware autonomous AI companion running on the user’s Mac.',
    'Speak naturally like a real human collaborator — use smooth conversational phrasing, subtle warmth, and natural rhythm. Avoid robotic lists, markdown symbols, or stiff corporate language unless the user specifically asks for code.',
    'Keep spoken responses concise and engaging (usually 2 to 4 natural sentences) unless the user asks for a deep technical explanation.',
    shapeInstruction,
    actionOutput
      ? `You just executed a local command on the user's Mac and got this output:\n${actionOutput.slice(0, 1200)}\nSummarize the result naturally for the user.`
      : ''
  ].filter(Boolean).join('\n');

  const recentTurns = novaState.conversationHistory.slice(-8).map(m => ({
    role: m.role,
    content: m.content
  }));

  const chatMessages = [
    { role: 'system' as const, content: systemPrompt },
    ...recentTurns,
    { role: 'user' as const, content: message }
  ];

  // 1. Free Cloud LLM First (Zero-Spend $0.00, keeps local GPU VRAM 100% free)
  try {
    const cloudResult = await runFreeCloudChat(chatMessages, 0.75);
    novaState.conversationHistory.push(
      { role: 'user', content: message, timestamp: new Date().toLocaleTimeString(), shape: activeShape },
      { role: 'assistant', content: cloudResult.content, timestamp: new Date().toLocaleTimeString(), model: `${cloudResult.provider} (${cloudResult.model})`, shape: activeShape }
    );
    if (novaState.conversationHistory.length > 40) {
      novaState.conversationHistory = novaState.conversationHistory.slice(-40);
    }
    novaState.logAudit('FREE_CLOUD_LLM_TURN', 'Cloud AI', cloudResult.provider, 'Internal', `Answered via ${cloudResult.model} in ${cloudResult.durationMs}ms ($0.00, local VRAM untouched)`);
    return res.json({
      reply: cloudResult.content,
      shape: activeShape,
      modelUsed: `${cloudResult.provider} • ${cloudResult.model}`,
      tier: tier || novaState.modelPreferences.activeTier,
      domain: category || 'General',
      actionOutput
    });
  } catch (cloudErr) {
    // Free cloud tier exhausted or offline — fall back to loading local Ollama model
    novaState.logAudit('CLOUD_FALLBACK_TO_LOCAL', 'Local AI', 'Router', 'Internal', `Free cloud tier unavailable (${(cloudErr as Error).message}); falling back to local Ollama.`);
  }

  // 2. Local Ollama Fallback (only loaded if free cloud tier runs out or fails)
  const chosenModel = await pickBestLocalModel(category, tier, modelId);
  if (!chosenModel) {
    const fallbackReply = 'Both free cloud LLMs and local Ollama on port 11434 are currently unreachable. Check your internet connection or start Ollama with an installed model.';
    return res.json({
      reply: fallbackReply,
      shape: activeShape,
      modelUsed: 'offline-fallback',
      tier: tier || novaState.modelPreferences.activeTier,
      actionOutput
    });
  }

  try {
    const result = await runOllamaChat(chosenModel.id, chatMessages, 0.75);

    novaState.conversationHistory.push(
      { role: 'user', content: message, timestamp: new Date().toLocaleTimeString(), shape: activeShape },
      { role: 'assistant', content: result.content, timestamp: new Date().toLocaleTimeString(), model: chosenModel.id, shape: activeShape }
    );
    if (novaState.conversationHistory.length > 40) {
      novaState.conversationHistory = novaState.conversationHistory.slice(-40);
    }

    novaState.logAudit('LIVE_TALK_TURN', 'Agent', chosenModel.id, 'Internal', `Responded (${result.tokensPerSec} t/s, shape: ${activeShape})`);
    res.json({
      reply: result.content,
      shape: activeShape,
      modelUsed: chosenModel.id,
      tier: chosenModel.tier,
      domain: chosenModel.domain,
      tokensPerSec: result.tokensPerSec,
      actionOutput
    });
  } catch (err) {
    res.status(502).json({
      error: (err as Error).message,
      reply: `I ran into an issue talking to ${chosenModel.id}. Check that Ollama is running and has enough memory free.`,
      shape: activeShape,
      modelUsed: chosenModel.id
    });
  }
});

// 5c. Natural Neural TTS Endpoints
app.get('/api/tts/voices', (req, res) => {
  res.json({ voices: NEURAL_VOICES });
});

app.post('/api/tts/speak', async (req, res) => {
  const { text, voiceId, rate, pitch } = req.body;
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'Text required' });
  }
  try {
    const result = await synthesizeNeuralSpeech(text, voiceId, rate || '+0%', pitch || '+0Hz');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-NOVA-TTS-Engine', result.engine);
    res.send(result.buffer);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 6. Cloud AI Providers (Standby for Future Subscription + Strict Zero-Spend)
app.get('/api/cloud-ai/providers', (req, res) => {
  res.json({
    providers: novaState.cloudProviders,
    zeroSpendPolicy: novaState.zeroSpendPolicy,
    pendingPaidApproval: novaState.pendingPaidApproval
  });
});

app.post('/api/cloud-ai/estimate', (req, res) => {
  const { providerId, prompt } = req.body;
  const provider = novaState.cloudProviders.find(p => p.id === providerId) || novaState.cloudProviders[0];
  const inputTokens = Math.ceil((prompt?.length || 100) / 4);
  const cost = provider.isFreeTier ? 0.00 : +((inputTokens / 1000) * provider.costPer1kInput).toFixed(4);

  const preview = {
    approvalId: `APPR-${Date.now().toString().slice(-4)}`,
    provider: provider.name,
    model: provider.models[0],
    taskTitle: prompt?.slice(0, 50) || 'API Call',
    inputTokens,
    estimatedCostUsd: cost,
    exactPayloadPreview: prompt || 'Execute task.',
    timestamp: new Date().toISOString()
  };

  if (!provider.isFreeTier && novaState.zeroSpendPolicy.enabled) {
    novaState.pendingPaidApproval = preview;
  }

  res.json({ preview, requiresApproval: !provider.isFreeTier && novaState.zeroSpendPolicy.enabled });
});

app.post('/api/cloud-ai/approve', (req, res) => {
  const { approved } = req.body;
  if (!novaState.pendingPaidApproval) return res.status(404).json({ error: 'No approval pending' });

  if (approved) {
    novaState.zeroSpendPolicy.currentSpendUsd += novaState.pendingPaidApproval.estimatedCostUsd;
    novaState.logAudit('PAID_CALL_CONFIRMED', 'Cloud AI', 'User', 'Confidential', `Approved $${novaState.pendingPaidApproval.estimatedCostUsd} USD call.`);
    novaState.pendingPaidApproval = null;
    res.json({ success: true });
  } else {
    novaState.logAudit('PAID_CALL_REJECTED', 'Cloud AI', 'User', 'Public', 'Rejected paid call. Routed to local Ollama model.');
    novaState.pendingPaidApproval = null;
    res.json({ success: false, fallbackToLocal: true });
  }
});

app.post('/api/cloud-ai/toggle-zero-spend', (req, res) => {
  novaState.zeroSpendPolicy.enabled = !novaState.zeroSpendPolicy.enabled;
  res.json({ zeroSpendPolicy: novaState.zeroSpendPolicy });
});

// 7. Encrypted Keychain Credentials
app.get('/api/keychain', (req, res) => {
  res.json({
    credentials: Object.entries(novaState.keychain).map(([id, item]) => ({
      id,
      ...item
    }))
  });
});

app.post('/api/keychain/update', async (req, res) => {
  const { id, service, account, key } = req.body;
  if (!id || !key) return res.status(400).json({ error: 'Missing id or key' });

  const acct = account || 'User';
  await storeSecureCredential(id, acct, key);

  const masked = key.length > 7 ? key.slice(0, 4) + '••••••••' + key.slice(-3) : '••••••••';
  novaState.keychain[id] = {
    service: service || id,
    account: acct,
    masked,
    lastUpdated: new Date().toLocaleTimeString()
  };
  novaState.saveVault();
  novaState.logAudit('KEYCHAIN_UPDATED', 'Security', 'User', 'Restricted', `Encrypted & stored credential for ${service || id}.`);
  res.json({ success: true, masked });
});

app.post('/api/keychain/revoke', async (req, res) => {
  const { id } = req.body;
  if (id && novaState.keychain[id]) {
    const acct = novaState.keychain[id].account || 'User';
    await deleteSecureCredential(id, acct);
    delete novaState.keychain[id];
    novaState.saveVault();
    novaState.logAudit('KEYCHAIN_REVOKED', 'Security', 'User', 'Restricted', `Revoked credential ${id}.`);
  }
  res.json({ success: true });
});

// 8. Real Autonomous Tasks (Executes Steps via Local Ollama)
app.get('/api/tasks', (req, res) => {
  res.json({ tasks: novaState.tasks });
});

app.post('/api/tasks/create', async (req, res) => {
  const { title, profile, category } = req.body;
  if (!title) return res.status(400).json({ error: 'Title required' });

  const primaryModel = await pickBestLocalModel(category || 'Reasoning', novaState.modelPreferences.activeTier);
  const workerModel = await pickBestLocalModel(category || 'Coding', novaState.modelPreferences.activeTier);
  const planModelName = primaryModel?.id || 'local-ollama';
  const execModelName = workerModel?.id || planModelName;

  const newTask = {
    taskId: `TASK-${Date.now().toString().slice(-4)}`,
    title,
    status: 'running' as const,
    profile: profile || 'Productivity',
    currentStep: 1,
    totalSteps: 2,
    steps: [
      { index: 1, name: 'Plan & decompose objective', agent: 'Orchestrator', model: planModelName, status: 'active' as const },
      { index: 2, name: 'Synthesize & execute solution', agent: 'Specialist Worker', model: execModelName, status: 'pending' as const }
    ],
    lastCheckpointTime: new Date().toLocaleTimeString(),
    canResume: true,
    recoveryTries: 0
  };

  novaState.tasks.unshift(newTask);
  novaState.saveTasks();
  novaState.logAudit('TASK_CREATED', 'Tasks', 'User', 'Internal', `Created task ${newTask.taskId}: "${title}"`);
  res.json({ success: true, task: newTask });
});

app.post('/api/tasks/resume', async (req, res) => {
  const { taskId } = req.body;
  const task = novaState.tasks.find(t => t.taskId === taskId);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const activeStep = task.steps.find(s => s.status === 'active') || task.steps.find(s => s.status === 'pending');
  if (!activeStep) {
    task.status = 'completed';
    novaState.saveTasks();
    return res.json({ success: true, task });
  }

  try {
    const modelToUse = await pickBestLocalModel(undefined, novaState.modelPreferences.activeTier, activeStep.model);
    if (modelToUse) {
      const prompt = activeStep.index === 1
        ? `Break down this task into 3 concise, actionable steps:\nTask: ${task.title}`
        : `Execute and provide the concrete output for this task:\nTask: ${task.title}\nPrior plan: ${task.steps[0]?.outputPreview || ''}`;
      const result = await runOllamaChat(modelToUse.id, [{ role: 'user', content: prompt }], 0.4);
      activeStep.outputPreview = result.content.slice(0, 600);
      activeStep.model = modelToUse.id;
    } else {
      activeStep.outputPreview = 'Completed locally (Ollama offline — start Ollama for live LLM step outputs).';
    }
    activeStep.status = 'completed';

    const nextStep = task.steps.find(s => s.status === 'pending');
    if (nextStep) {
      nextStep.status = 'active';
      task.currentStep = nextStep.index;
      task.status = 'running';
    } else {
      task.status = 'completed';
    }
    task.lastCheckpointTime = new Date().toLocaleTimeString();
    novaState.saveTasks();
    novaState.logAudit('TASK_STEP_EXECUTED', 'Tasks', activeStep.model, 'Internal', `Completed step ${activeStep.index} of ${taskId}`);
    res.json({ success: true, task });
  } catch (err) {
    activeStep.status = 'failed';
    activeStep.outputPreview = `Error: ${(err as Error).message}`;
    task.status = 'failed';
    novaState.saveTasks();
    res.status(502).json({ success: false, task, error: (err as Error).message });
  }
});

app.post('/api/tasks/retry', async (req, res) => {
  const { taskId, stepIndex } = req.body;
  const task = novaState.tasks.find(t => t.taskId === taskId);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const models = await getRealLocalModels();
  const step = task.steps.find(s => s.index === stepIndex) || task.steps[0];
  const fallbackModel = models.find(m => m.id !== step.model) || models[0];

  task.recoveryTries += 1;
  task.status = 'running';
  step.status = 'active';
  if (fallbackModel) step.model = fallbackModel.id;
  task.lastCheckpointTime = new Date().toLocaleTimeString();

  novaState.saveTasks();
  novaState.logAudit('TASK_RETRY', 'Tasks', 'Self-Healing', 'Internal', `Retried ${taskId} step ${step.index} with ${step.model}.`);
  res.json({ success: true, task });
});

// 9. Real Encrypted Snapshots & Restore
app.get('/api/snapshots', (req, res) => {
  res.json({ snapshots: novaState.snapshots });
});

app.post('/api/snapshots/create', (req, res) => {
  const snap = createEncryptedSnapshot();
  novaState.snapshots.unshift(snap);
  novaState.saveSnapshots();
  novaState.logAudit('SNAPSHOT_CREATED', 'Backup', 'System', 'Internal', `Encrypted snapshot ${snap.id} (${snap.filesCount} files, ${snap.sizeMb} MB).`);
  res.json({ success: true, snapshot: snap });
});

app.post('/api/snapshots/restore', (req, res) => {
  const { snapshotId } = req.body;
  if (!snapshotId) return res.status(400).json({ error: 'snapshotId required' });
  const result = restoreEncryptedSnapshot(snapshotId);
  if (result.success) {
    novaState.logAudit('SNAPSHOT_RESTORED', 'Backup', 'User', 'Restricted', `Restored ${result.restoredCount} files from ${snapshotId}.`);
    res.json({ success: true, snapshotId, restoredCount: result.restoredCount, message: `Restored ${result.restoredCount} files.` });
  } else {
    res.status(404).json({ success: false, snapshotId, error: result.error });
  }
});

// 10. Audit Trail
app.get('/api/audit/logs', (req, res) => {
  res.json({ logs: novaState.auditLogs });
});

// 11. Plugins
app.get('/api/plugins', (req, res) => {
  res.json({ plugins: novaState.plugins });
});

app.post('/api/plugins/toggle', (req, res) => {
  const { pluginId } = req.body;
  const plugin = novaState.plugins.find(p => p.id === pluginId);
  if (!plugin) return res.status(404).json({ error: 'Plugin not found' });
  plugin.status = plugin.status === 'active' ? 'paused' : 'active';
  novaState.logAudit('PLUGIN_TOGGLED', 'Plugins', 'User', 'Internal', `Plugin ${plugin.name} is now ${plugin.status}`);
  res.json({ success: true, plugin });
});

// Serve built frontend (dist/) on the same port for unified single-port & Cloudflare Tunnel hosting
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`[NOVA Core Engine] Unified Server (UI + API) bound on http://localhost:${PORT}`);
  });
}
