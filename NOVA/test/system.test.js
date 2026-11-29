import test from 'node:test';
import assert from 'node:assert';
import { novaState } from '../server/services/state.ts';
import {
  CATEGORY_DESCRIPTIONS,
  classifyFileByPath,
  classifyModelMetadata,
  decryptBuffer,
  encryptBuffer,
  getRealFiles,
  getRealHardware,
  readRealFile
} from '../server/services/system.ts';
import { NEURAL_VOICES, prepareSpeechText } from '../server/services/tts.ts';
import { detectModelCommand, detectRequestedShape, tryEvaluateMath } from '../server/index.ts';

test('Domain 1: Real macOS Hardware Telemetry', () => {
  const hw = getRealHardware();
  assert.ok(hw.platform.includes('macOS'));
  assert.ok(hw.unifiedMemoryTotalGb > 0);
  assert.ok(hw.chip.length > 0);
  assert.ok(hw.thermalState === 'Nominal' || hw.thermalState === 'Elevated');
});

test('Domain 2: Recursive Workspace Files & Conservative Classification', () => {
  const rootFiles = getRealFiles();
  assert.ok(rootFiles.some(f => f.name === 'package.json'));
  const srcFiles = getRealFiles('src');
  assert.ok(srcFiles.some(f => f.name === 'App.tsx'));

  assert.strictEqual(classifyFileByPath('README.md'), 'Public');
  assert.strictEqual(classifyFileByPath('.env.local'), 'Restricted');
  assert.strictEqual(classifyFileByPath('src/App.tsx'), 'Internal');
  assert.strictEqual(classifyFileByPath('unknown_blob.bin'), 'Confidential');
  assert.ok(readRealFile('../../etc/passwd').includes('Access denied'));
});

test('Domain 3: AES-256-GCM Encryption & Zero-Spend Policy', () => {
  const secret = Buffer.from('nova-e2ee-secret-payload');
  const encrypted = encryptBuffer(secret);
  assert.notDeepStrictEqual(encrypted, secret);
  const decrypted = decryptBuffer(encrypted);
  assert.deepStrictEqual(decrypted, secret);

  assert.strictEqual(novaState.zeroSpendPolicy.enabled, true);
  assert.strictEqual(novaState.zeroSpendPolicy.budgetCapUsd, 0.00);
});

test('Domain 4: Ollama Model Work Categorization & Light/Heavy Tiers', () => {
  const coder = classifyModelMetadata('qwen2.5-coder:14b', 9.0, '14B');
  assert.strictEqual(coder.domain, 'Coding');
  assert.strictEqual(coder.tier, 'heavy');

  const lightChat = classifyModelMetadata('llama3.2:3b', 2.0, '3B');
  assert.strictEqual(lightChat.tier, 'light');

  const reasoner = classifyModelMetadata('deepseek-r1:8b', 4.9, '8B');
  assert.strictEqual(reasoner.domain, 'Reasoning');

  assert.ok(CATEGORY_DESCRIPTIONS.Coding.need.length > 10);
});

test('Domain 5: Natural Neural Voice Pipeline', () => {
  assert.ok(NEURAL_VOICES.length >= 4);
  const cleaned = prepareSpeechText('**Hello**! Check `server/index.ts` and ```const x = 1;```');
  assert.ok(!cleaned.includes('**'));
  assert.ok(!cleaned.includes('```'));
  assert.ok(cleaned.includes('Hello'));
});

test('Domain 6: Ollama Launch/Load & Immediate Unload/Stop Command Engine', () => {
  // Voice/text command detection
  const loadCmd1 = detectModelCommand('load model');
  assert.ok(loadCmd1);
  assert.strictEqual(loadCmd1.action, 'load');

  const loadCmd2 = detectModelCommand('load qwen3:8b');
  assert.ok(loadCmd2);
  assert.strictEqual(loadCmd2.action, 'load');
  assert.strictEqual(loadCmd2.targetModelName, 'qwen3:8b');

  const launchCmd = detectModelCommand('launch and load qwen2.5-coder:1.5b');
  assert.ok(launchCmd);
  assert.strictEqual(launchCmd.action, 'load');
  assert.strictEqual(launchCmd.targetModelName, 'qwen2.5-coder:1.5b');

  const unloadCmd1 = detectModelCommand('unload model');
  assert.ok(unloadCmd1);
  assert.strictEqual(unloadCmd1.action, 'unload');

  const unloadCmd2 = detectModelCommand('stop qwen3.5-heretic:4b');
  assert.ok(unloadCmd2);
  assert.strictEqual(unloadCmd2.action, 'unload');
  assert.strictEqual(unloadCmd2.targetModelName, 'qwen3.5-heretic:4b');

  const stopOllama = detectModelCommand('stop ollama');
  assert.ok(stopOllama);
  assert.strictEqual(stopOllama.action, 'stop_ollama');
});

test('Domain 7: Universal Particle Inspector, Math Calculation & Spider-Man Mask Detection', () => {
  // 1. Math evaluation & formatting
  const math1 = tryEvaluateMath('1 + 1');
  assert.strictEqual(math1, '1 + 1 = 2');

  const math2 = tryEvaluateMath('25 * 4');
  assert.strictEqual(math2, '25 * 4 = 100');

  const math3 = tryEvaluateMath('10 / 2');
  assert.strictEqual(math3, '10 / 2 = 5');

  // 2. detectRequestedShape with math prompts
  const shapeMath1 = detectRequestedShape("what's 1 + 1");
  assert.strictEqual(shapeMath1, 'math:1 + 1 = 2');

  const shapeMath2 = detectRequestedShape('show me 5 + 5');
  assert.strictEqual(shapeMath2, 'math:5 + 5 = 10');

  // 3. Spider-Man mask detection
  const spidey1 = detectRequestedShape('become Spider-Man mask');
  assert.strictEqual(spidey1, 'spiderman');

  const spidey2 = detectRequestedShape('turn into spiderman');
  assert.strictEqual(spidey2, 'spiderman');

  // 4. Iconic presets
  assert.strictEqual(detectRequestedShape('morph into saturn'), 'saturn');
  assert.strictEqual(detectRequestedShape('take the shape of atom'), 'atom');
  assert.strictEqual(detectRequestedShape('show me infinity'), 'infinity');
  assert.strictEqual(detectRequestedShape('form a heart'), 'heart');
});
