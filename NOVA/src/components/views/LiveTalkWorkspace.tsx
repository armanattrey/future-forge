import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Sparkles,
  Zap,
  Cpu,
  MessageSquare,
  ShieldCheck,
  ShieldAlert,
  Power
} from 'lucide-react';
import { SolarParticleCanvas } from '../SolarParticleCanvas';
import { ParticleInspectorHUD } from '../ParticleInspectorHUD';
import {
  LocalModel,
  ModelCategory,
  ModelTier,
  NeuralVoiceOption,
  ParticleInspectorStats,
  ParticleShape,
  ThemeMode
} from '../../types';

interface LiveTalkWorkspaceProps {
  theme: ThemeMode;
  localModels: LocalModel[];
  activeTier: ModelTier;
  activeCategory: ModelCategory;
  onChangeModelPreference: (tier: ModelTier, category: ModelCategory) => void;
  autonomousUnlocked: boolean;
  onOpenBiometric: () => void;
  onLogAudit: (action: string, domain: string, details: string) => void;
  onToggleModelLoad?: (modelId: string, action: 'load' | 'unload') => void;
  onRefreshModels?: () => void;
}

interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  model?: string;
  shape?: ParticleShape;
}

const SHAPE_OPTIONS: { id: ParticleShape; label: string }[] = [
  { id: 'circle', label: 'Circle' },
  { id: 'math:1 + 1 = 2', label: '1 + 1 = 2' },
  { id: 'spiderman', label: 'Spider-Man' },
  { id: 'saturn', label: 'Saturn' },
  { id: 'atom', label: 'Atom' },
  { id: 'infinity', label: 'Infinity' },
  { id: 'heart', label: 'Heart' },
  { id: 'galaxy', label: 'Galaxy' },
  { id: 'star', label: 'Star' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'square', label: 'Square' },
  { id: 'umbrella', label: 'Umbrella' },
  { id: 'human', label: 'Human' }
];

const WORK_CATEGORIES: ModelCategory[] = ['General', 'Coding', 'Reasoning', 'Lightweight', 'Vision'];

function tryLocalMath(expr: string): string | null {
  try {
    const sanitized = expr.replace(/[x×]/gi, '*').replace(/[÷]/g, '/').replace(/[^0-9\+\-\*\/\.\s\(\)]/g, '');
    if (!sanitized.trim() || !/\d/.test(sanitized)) return null;
    const fn = new Function(`"use strict"; return (${sanitized});`);
    const val = fn();
    if (typeof val === 'number' && !isNaN(val) && isFinite(val)) {
      const rounded = Number.isInteger(val) ? val : +val.toFixed(3);
      return `${expr.trim()} = ${rounded}`;
    }
  } catch {}
  return null;
}

function detectLocalShape(text: string): ParticleShape | null {
  const lower = text.toLowerCase().trim();

  // Math equations: e.g. "what's 1 + 1", "show me 1 + 1", "calculate 25 * 4"
  const mathRegex = /(?:what(?:'s|\s+is)?|calculate|show\s+(?:me\s+)?|solve)?\s*(\b\d+(?:\.\d+)?\s*[\+\-\*\/\^x×÷]\s*\d+(?:\.\d+)?(?:\s*[\+\-\*\/\^x×÷]\s*\d+(?:\.\d+)?)*\b)/i;
  const mMatch = lower.match(mathRegex);
  if (mMatch && mMatch[1]) {
    const res = tryLocalMath(mMatch[1]);
    if (res) return `math:${res}`;
  }

  // Spider-Man mask
  if (/\b(spider-?man|spidey)\b/i.test(lower)) return 'spiderman';

  // Iconic shapes
  if (/\b(saturn|planet)\b/.test(lower)) return 'saturn';
  if (/\b(atom|quantum)\b/.test(lower)) return 'atom';
  if (/\b(infinity|lemniscate|infinite)\b/.test(lower)) return 'infinity';
  if (/\b(heart|love|cardioid)\b/.test(lower)) return 'heart';
  if (/\b(galaxy|spiral|vortex)\b/.test(lower)) return 'galaxy';
  if (/\b(umbrella|parasol)\b/.test(lower)) return 'umbrella';
  if (/\b(star|pentagram)\b/.test(lower)) return 'star';
  if (/\b(triangle|pyramid)\b/.test(lower)) return 'triangle';
  if (/\b(square|cube|box)\b/.test(lower)) return 'square';
  if (/\b(female|woman|girl|lady)\b/.test(lower) && /\b(shape|form|human|person|silhouette|look|turn|be|become)\b/.test(lower)) return 'human_female';
  if (/\b(male|man|boy|guy)\b/.test(lower) && /\b(shape|form|human|person|silhouette|look|turn|be|become)\b/.test(lower)) return 'human_male';
  if (/\b(human|person|silhouette|body|figure)\b/.test(lower)) return 'human';
  if (/\b(circle|orb|sphere|ball|reset shape)\b/.test(lower)) return 'circle';

  // Arbitrary morph requests: "morph into <X>", "show me <X>"
  const morphMatch = lower.match(/(?:morph|change|shift|turn|transform|draw|show\s+me|take\s+(?:on|the)?\s*(?:form|shape)?\s*(?:of)?)\s+(?:into\s+|a\s+|an\s+|the\s+)?([a-zA-Z0-9\s\+\-\*\/=]+?)(?:\s+shape|\s+form|\s+now|\.|$)/i);
  if (morphMatch && morphMatch[1]) {
    const rawTarget = morphMatch[1].trim();
    if (rawTarget && !['it', 'this', 'that', 'shape', 'form', 'me', 'model'].includes(rawTarget)) {
      return `custom:${rawTarget.toUpperCase()}`;
    }
  }

  return null;
}

export const LiveTalkWorkspace: React.FC<LiveTalkWorkspaceProps> = ({
  theme,
  localModels,
  activeTier,
  activeCategory,
  onChangeModelPreference,
  autonomousUnlocked,
  onOpenBiometric,
  onLogAudit,
  onToggleModelLoad,
  onRefreshModels
}) => {
  const [shape, setShape] = useState<ParticleShape>('circle');
  const [inspectorStats, setInspectorStats] = useState<ParticleInspectorStats | null>(null);
  const [customDrawingPoints, setCustomDrawingPoints] = useState<{ x: number; y: number }[] | null>(null);
  const [interactionMode, setInteractionMode] = useState<'repel' | 'attract' | 'vortex' | 'gravity' | 'scatter'>('repel');
  const [colorTheme, setColorTheme] = useState<'auto' | 'solar' | 'spiderman' | 'cyber' | 'plasma' | 'matrix'>('auto');
  const [agentState, setAgentState] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [inputText, setInputText] = useState('');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voices, setVoices] = useState<NeuralVoiceOption[]>([]);
  const [selectedVoice, setSelectedVoice] = useState('en-US-AvaMultilingualNeural');
  const [showTranscript, setShowTranscript] = useState(true);
  const [liveTranscriptPreview, setLiveTranscriptPreview] = useState('');
  const [messages, setMessages] = useState<TranscriptEntry[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: 'NOVA is online locally. Talk to me, ask me to morph into a triangle, star, umbrella, square, or human silhouette, or switch between light and heavy Ollama models anytime.',
      timestamp: new Date().toLocaleTimeString(),
      model: 'NOVA Local Core',
      shape: 'circle'
    }
  ]);

  const recognitionRef = useRef<any>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number>(0);
  const activeAudioElRef = useRef<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch('/api/tts/voices')
      .then(r => r.json())
      .then(data => {
        if (data.voices?.length) setVoices(data.voices);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    return () => {
      stopListening();
      if (activeAudioElRef.current) {
        activeAudioElRef.current.pause();
      }
      cancelAnimationFrame(levelRafRef.current);
    };
  }, []);

  const stopAudioMeter = () => {
    cancelAnimationFrame(levelRafRef.current);
    setAudioLevel(0);
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(t => t.stop());
      micStreamRef.current = null;
    }
  };

  const startMicMeter = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = audioCtxRef.current || new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume();

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length / 255;
        setAudioLevel(Math.min(1, avg * 2.4));
        levelRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Mic permission unavailable; particle canvas still runs cleanly
    }
  };

  const speakNaturally = async (text: string) => {
    if (!voiceEnabled || !text.trim()) {
      setAgentState('idle');
      return;
    }

    if (activeAudioElRef.current) {
      activeAudioElRef.current.pause();
      activeAudioElRef.current = null;
    }

    setAgentState('speaking');

    try {
      const res = await fetch('/api/tts/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voiceId: selectedVoice })
      });

      if (!res.ok) throw new Error('TTS request failed');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      activeAudioElRef.current = audio;

      // Drive solar particle pulsation directly from NOVA's neural speech audio
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = audioCtxRef.current || new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume();

      const src = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      analyser.connect(ctx.destination);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const pump = () => {
        if (audio.paused || audio.ended) {
          setAudioLevel(0);
          return;
        }
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        setAudioLevel(Math.min(1, (sum / dataArray.length / 255) * 2.2));
        levelRafRef.current = requestAnimationFrame(pump);
      };

      audio.onplay = () => pump();
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setAudioLevel(0);
        setAgentState('idle');
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        setAudioLevel(0);
        setAgentState('idle');
      };

      await audio.play();
    } catch {
      // Graceful browser speech fallback
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(text);
        u.rate = 1.0;
        u.onend = () => setAgentState('idle');
        window.speechSynthesis.speak(u);
      } else {
        setAgentState('idle');
      }
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    // Instant zero-latency particle morph on local shape detection
    const instantShape = detectLocalShape(trimmed);
    if (instantShape) setShape(instantShape);

    const userMsg: TranscriptEntry = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString(),
      shape: instantShape || shape
    };
    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    setAgentState('thinking');

    try {
      const res = await fetch('/api/agent/talk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          category: activeCategory,
          tier: activeTier,
          currentShape: instantShape || shape
        })
      });
      const data = await res.json();

      if (data.shape) setShape(data.shape);
      if (data.action && onRefreshModels) {
        onRefreshModels();
      }

      const replyText = data.reply || data.error || 'No response from local model.';
      setMessages(prev => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: replyText,
          timestamp: new Date().toLocaleTimeString(),
          model: data.modelUsed,
          shape: data.shape
        }
      ]);

      onLogAudit('LIVE_TALK', 'Agent', `Talked with ${data.modelUsed || 'local model'} (shape: ${data.shape || shape})`);
      await speakNaturally(replyText);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Could not reach the NOVA backend: ${(err as Error).message}`,
          timestamp: new Date().toLocaleTimeString()
        }
      ]);
      setAgentState('idle');
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    stopAudioMeter();
    setLiveTranscriptPreview('');
    if (agentState === 'listening') setAgentState('idle');
  };

  const startListening = async () => {
    if (agentState === 'listening') {
      stopListening();
      return;
    }

    if (activeAudioElRef.current) {
      activeAudioElRef.current.pause();
    }

    const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setMessages(prev => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: 'assistant',
          content: 'Live browser speech recognition is not supported in this browser (try Chrome or Safari). You can still type below and hear NOVA respond in natural neural voice.',
          timestamp: new Date().toLocaleTimeString()
        }
      ]);
      return;
    }

    setAgentState('listening');
    await startMicMeter();

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognitionRef.current = recognition;

    let finalSpoken = '';
    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalSpoken += transcript + ' ';
        } else {
          interim += transcript;
        }
      }
      const combined = (finalSpoken + interim).trim();
      setLiveTranscriptPreview(combined);
      const quickShape = detectLocalShape(combined);
      if (quickShape) setShape(quickShape);
    };

    recognition.onend = () => {
      stopAudioMeter();
      recognitionRef.current = null;
      const toSend = finalSpoken.trim() || liveTranscriptPreview.trim();
      setLiveTranscriptPreview('');
      if (toSend) {
        sendMessage(toSend);
      } else {
        setAgentState('idle');
      }
    };

    recognition.onerror = () => {
      stopListening();
    };

    recognition.start();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(inputText);
  };

  return (
    <div className="grid grid-cols-12 gap-2.5 h-[calc(100vh-48px)] p-2.5 overflow-hidden text-xs">
      {/* Main Solar Particle Stage */}
      <div className={`${showTranscript ? 'col-span-12 lg:col-span-8' : 'col-span-12'} nova-panel rounded-xl flex flex-col overflow-hidden relative`}>
        {/* Top Floating Controls */}
        <div className="nova-panel-header px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 z-10">
          <div className="flex items-center gap-2">
            {/* Light / Heavy Switcher */}
            <div className="flex items-center bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 font-mono text-[10px]">
              <button
                onClick={() => onChangeModelPreference('light', activeCategory)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                  activeTier === 'light' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Fast, low-memory local Ollama models"
              >
                <Zap className="w-3 h-3 text-amber-400" />
                <span>Light</span>
              </button>
              <button
                onClick={() => onChangeModelPreference('heavy', activeCategory)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                  activeTier === 'heavy' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
                title="High-capability local Ollama models"
              >
                <Cpu className="w-3 h-3 text-sky-400" />
                <span>Heavy</span>
              </button>
            </div>

            {/* Work Category Selector */}
            <select
              value={activeCategory}
              onChange={e => onChangeModelPreference(activeTier, e.target.value as ModelCategory)}
              className="nova-input rounded-lg px-2 py-1 text-[11px] font-mono focus:outline-none"
              title="Select work category for model routing"
            >
              {WORK_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            <span className="hidden sm:inline text-[10px] font-mono text-slate-500">
              {localModels.length > 0 ? `${localModels.length} Ollama models` : 'Ollama standby'}
            </span>

            {/* Active Model Quick Launch & Load / Unload & Stop Button */}
            {(() => {
              const activeModel = localModels.find(m => m.tier === activeTier && m.domain === activeCategory) || localModels[0];
              if (!activeModel || !onToggleModelLoad) return null;
              const isLoaded = activeModel.status === 'loaded' || activeModel.status === 'resident';
              return (
                <button
                  type="button"
                  onClick={() => onToggleModelLoad(activeModel.id, isLoaded ? 'unload' : 'load')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[10px] transition-all ${
                    isLoaded
                      ? 'bg-red-950/40 border-red-800 text-red-300 hover:bg-red-900/60'
                      : 'bg-emerald-950/40 border-emerald-800 text-emerald-300 hover:bg-emerald-900/60'
                  }`}
                  title={isLoaded ? `Unload ${activeModel.name} and stop model runner process immediately` : `Launch Ollama and load ${activeModel.name} into GPU memory`}
                >
                  <Power className={`w-3 h-3 ${isLoaded ? 'text-red-400' : 'text-emerald-400'}`} />
                  <span>{isLoaded ? `Unload & Stop (${activeModel.name.split(':')[0]})` : `Launch & Load (${activeModel.name.split(':')[0]})`}</span>
                </button>
              );
            })()}
          </div>

          <div className="flex items-center gap-2">
            {/* Biometric Autonomous Badge */}
            <button
              onClick={onOpenBiometric}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-mono transition-colors ${
                autonomousUnlocked
                  ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-400'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
              title="Verify Touch ID to unlock low-restriction autonomous execution"
            >
              {autonomousUnlocked ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3 text-amber-400" />}
              <span>{autonomousUnlocked ? 'Autonomous Unlocked' : 'Unlock Touch ID'}</span>
            </button>

            {/* Neural Voice Selector */}
            <select
              value={selectedVoice}
              onChange={e => setSelectedVoice(e.target.value)}
              className="nova-input rounded-lg px-2 py-1 text-[11px] font-mono focus:outline-none max-w-[165px]"
              title="Select natural neural voice"
            >
              {voices.length === 0 ? (
                <option value="en-US-AvaMultilingualNeural">Ava (Natural)</option>
              ) : (
                voices.map(v => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))
              )}
            </select>

            <button
              onClick={() => setVoiceEnabled(v => !v)}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700"
              title={voiceEnabled ? 'Mute voice output' : 'Enable neural voice output'}
            >
              {voiceEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
            </button>

            <button
              onClick={() => setShowTranscript(s => !s)}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700"
              title="Toggle conversation panel"
            >
              <MessageSquare className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Particle Canvas */}
        <div className="flex-1 relative overflow-hidden">
          <SolarParticleCanvas
            shape={shape}
            customDrawingPoints={customDrawingPoints}
            interactionMode={interactionMode}
            colorTheme={colorTheme}
            audioLevel={audioLevel}
            agentState={agentState}
            theme={theme}
            onStatsUpdate={setInspectorStats}
          />

          {/* Universal Particle Inspector HUD */}
          <ParticleInspectorHUD
            stats={inspectorStats}
            onMorphShape={(newShape) => {
              setCustomDrawingPoints(null);
              setShape(newShape);
              sendMessage(`morph into ${newShape}`);
            }}
            onMorphDrawing={(points) => {
              setCustomDrawingPoints(points);
              setShape('custom_drawing');
              onLogAudit('PARTICLE_DRAWING_MORPH', 'Visuals', `Morphed particles to custom sketch (${points.length} points)`);
            }}
            interactionMode={interactionMode}
            onChangeInteractionMode={setInteractionMode}
            colorTheme={colorTheme}
            onChangeColorTheme={setColorTheme}
          />

          {/* Subtle Status Pill */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/50 backdrop-blur-md border border-slate-800/80 text-[11px] font-mono text-slate-300 flex items-center gap-2 pointer-events-none">
            <span className={`w-1.5 h-1.5 rounded-full ${
              agentState === 'listening' ? 'bg-red-400 animate-ping'
              : agentState === 'speaking' ? 'bg-amber-300 animate-pulse'
              : agentState === 'thinking' ? 'bg-sky-400 animate-pulse'
              : 'bg-slate-400'
            }`} />
            <span>
              {agentState === 'listening' ? (liveTranscriptPreview || 'Listening to your voice...')
                : agentState === 'thinking' ? 'Thinking locally...'
                : agentState === 'speaking' ? 'Speaking...'
                : `Form: ${shape.replace('_', ' ')}`}
            </span>
          </div>

          {/* Shape Morph Quick Selector */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/55 backdrop-blur-md border border-slate-800/80 max-w-[95%]">
            {SHAPE_OPTIONS.map(opt => (
              <button
                key={opt.id}
                onClick={() => setShape(opt.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-mono transition-all ${
                  shape === opt.id
                    ? 'bg-slate-200 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Voice / Text Command Chips */}
        <div className="px-3 py-1.5 border-t border-nova-border/50 flex flex-wrap items-center gap-1.5 bg-slate-950/40 text-[10px]">
          <span className="text-slate-500 font-mono">Say or click:</span>
          <button
            type="button"
            onClick={() => sendMessage("show me 1 + 1")}
            className="px-2 py-0.5 rounded bg-sky-950/40 hover:bg-sky-900/60 border border-sky-800/80 text-sky-300 font-mono transition-colors"
          >
            "show me 1 + 1"
          </button>
          <button
            type="button"
            onClick={() => sendMessage("become Spider-Man mask")}
            className="px-2 py-0.5 rounded bg-red-950/40 hover:bg-red-900/60 border border-red-800/80 text-red-300 font-mono transition-colors"
          >
            "Spider-Man mask"
          </button>
          <button
            type="button"
            onClick={() => sendMessage("turn into saturn")}
            className="px-2 py-0.5 rounded bg-amber-950/40 hover:bg-amber-900/60 border border-amber-800/80 text-amber-300 font-mono transition-colors"
          >
            "Saturn"
          </button>
          <button
            type="button"
            onClick={() => sendMessage('load model')}
            className="px-2 py-0.5 rounded bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-800/80 text-emerald-300 font-mono transition-colors"
          >
            "load model"
          </button>
          <button
            type="button"
            onClick={() => sendMessage('unload model')}
            className="px-2 py-0.5 rounded bg-red-950/40 hover:bg-red-900/60 border border-red-800/80 text-red-300 font-mono transition-colors"
          >
            "unload model"
          </button>
          <button
            type="button"
            onClick={() => sendMessage('scan active models')}
            className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-mono transition-colors"
          >
            "scan active models"
          </button>
          <button
            type="button"
            onClick={() => sendMessage('play radha krishn theme song on youtube')}
            className="px-2 py-0.5 rounded bg-purple-950/40 hover:bg-purple-900/60 border border-purple-800/80 text-purple-300 font-mono transition-colors"
          >
            "play on YouTube (Chrome)"
          </button>
        </div>

        {/* Bottom Voice + Text Talk Bar */}
        <form onSubmit={handleFormSubmit} className="p-2.5 border-t border-nova-border flex items-center gap-2 bg-nova-panel">
          <button
            type="button"
            onClick={startListening}
            className={`p-2.5 rounded-xl border transition-all shrink-0 ${
              agentState === 'listening'
                ? 'bg-red-500/20 border-red-500/60 text-red-300 animate-pulse'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
            }`}
            title={agentState === 'listening' ? 'Stop listening' : 'Talk to NOVA'}
          >
            {agentState === 'listening' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            placeholder='Talk or type... try "take a triangle shape", "become a female human", or "run: ls -la"'
            className="flex-1 nova-input rounded-xl px-3.5 py-2 text-xs focus:outline-none"
          />

          <button
            type="submit"
            disabled={!inputText.trim() || agentState === 'thinking'}
            className="px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-white text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>

      {/* Conversation Transcript Side Panel */}
      {showTranscript && (
        <div className="col-span-12 lg:col-span-4 nova-panel rounded-xl flex flex-col overflow-hidden">
          <div className="nova-panel-header px-3.5 py-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-medium text-slate-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Live Conversation</span>
            </div>
            <span className="text-[10px] font-mono text-slate-500">{messages.length} turns</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {messages.map(m => (
              <div
                key={m.id}
                className={`p-2.5 rounded-xl border text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-slate-800/70 border-slate-700/70 text-slate-100 ml-6'
                    : 'nova-card text-slate-200 mr-4'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 mb-1">
                  <span>{m.role === 'user' ? 'You' : (m.model || 'NOVA')}</span>
                  <span>{m.timestamp}</span>
                </div>
                <p className="whitespace-pre-wrap">{m.content}</p>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        </div>
      )}
    </div>
  );
};
