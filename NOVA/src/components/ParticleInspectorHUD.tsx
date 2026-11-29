import React, { useState, useRef, useEffect } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Edit3,
  RotateCcw,
  Upload,
  Eye,
  Sliders,
  Maximize2,
  Minimize2,
  Send,
  Zap,
  MousePointer
} from 'lucide-react';
import { ParticleInspectorStats } from '../types';

interface ParticleInspectorHUDProps {
  stats: ParticleInspectorStats | null;
  onMorphShape: (shape: string) => void;
  onMorphDrawing: (points: { x: number; y: number }[]) => void;
  interactionMode: 'repel' | 'attract' | 'vortex' | 'gravity' | 'scatter';
  onChangeInteractionMode: (mode: 'repel' | 'attract' | 'vortex' | 'gravity' | 'scatter') => void;
  colorTheme: 'auto' | 'solar' | 'spiderman' | 'cyber' | 'plasma' | 'matrix';
  onChangeColorTheme: (theme: 'auto' | 'solar' | 'spiderman' | 'cyber' | 'plasma' | 'matrix') => void;
}

export const ParticleInspectorHUD: React.FC<ParticleInspectorHUDProps> = ({
  stats,
  onMorphShape,
  onMorphDrawing,
  interactionMode,
  onChangeInteractionMode,
  colorTheme,
  onChangeColorTheme
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'prompt' | 'draw' | 'physics'>('prompt');
  const [promptInput, setPromptInput] = useState('');
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState<{ x: number; y: number }[]>([]);

  const sketchCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Clear sketch pad
  const handleClearSketch = () => {
    setDrawingPoints([]);
    const canvas = sketchCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  // Sketch pad drawing handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = sketchCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setIsDrawing(true);
    setDrawingPoints(prev => [...prev, { x, y }]);

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = sketchCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setDrawingPoints(prev => [...prev, { x, y }]);

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  const handleMouseUp = () => {
    setIsDrawing(false);
  };

  // Apply drawing to particle visualizer
  const handleApplyDrawing = () => {
    if (drawingPoints.length < 2) return;
    onMorphDrawing(drawingPoints);
  };

  // Handle image upload and rasterize edges to points
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.src = url;

    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = sketchCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min((canvas.width * 0.9) / img.width, (canvas.height * 0.9) / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = (canvas.width - dw) / 2;
      const dy = (canvas.height - dh) / 2;

      ctx.drawImage(img, dx, dy, dw, dh);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      const sampled: { x: number; y: number }[] = [];

      for (let y = 0; y < canvas.height; y += 3) {
        for (let x = 0; x < canvas.width; x += 3) {
          const idx = (y * canvas.width + x) * 4;
          // check darkness or alpha
          const alpha = data[idx + 3];
          const brightness = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
          if (alpha > 80 && (brightness < 180 || brightness > 80)) {
            sampled.push({ x, y });
          }
        }
      }

      if (sampled.length > 10) {
        setDrawingPoints(sampled);
        onMorphDrawing(sampled);
      }
    };
  };

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim()) return;
    onMorphShape(promptInput.trim());
  };

  return (
    <div className="absolute top-3 right-3 z-30 flex flex-col items-end text-xs font-mono select-none">
      {/* Collapsed HUD Trigger Pill */}
      <button
        type="button"
        onClick={() => setIsOpen(v => !v)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-slate-800 text-slate-200 shadow-xl backdrop-blur-md transition-all hover:border-slate-700"
        title="Open Particle Inspector & Universal Visual Controller"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <span className="font-semibold text-[11px] text-sky-400">Particle Inspector</span>
        {stats && (
          <span className="hidden sm:inline text-[10px] text-slate-400">
            {stats.totalParticles} pts • {stats.fps} FPS
          </span>
        )}
        {isOpen ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
      </button>

      {/* Expanded Inspector Panel */}
      {isOpen && (
        <div className="mt-2 w-[340px] sm:w-[380px] rounded-2xl bg-slate-950/95 border border-slate-800 shadow-2xl backdrop-blur-xl p-3.5 space-y-3 animate-in fade-in slide-in-from-top-2 duration-150">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
            <div className="flex items-center gap-1.5 text-slate-200 font-semibold text-xs">
              <Eye className="w-4 h-4 text-sky-400" />
              <span>Universal Particle Inspector</span>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-950/50 border border-sky-800/70 text-sky-300">
              Active Form: {stats?.activeShape || 'circle'}
            </span>
          </div>

          {/* Telemetry Diagnostics Grid */}
          <div className="grid grid-cols-4 gap-1.5 p-2 rounded-xl bg-slate-900/80 border border-slate-800/70 text-[10px]">
            <div>
              <span className="text-slate-500 block">Particles</span>
              <span className="text-slate-200 font-bold">{stats?.totalParticles || 820}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Frame Rate</span>
              <span className="text-emerald-400 font-bold">{stats?.fps || 60} FPS</span>
            </div>
            <div>
              <span className="text-slate-500 block">Centroid</span>
              <span className="text-sky-300 font-bold">{stats ? `${stats.centroidX},${stats.centroidY}` : 'center'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Dispersion</span>
              <span className="text-amber-300 font-bold">{stats?.dispersion || 140}px</span>
            </div>
          </div>

          {/* Tab Selector */}
          <div className="grid grid-cols-3 gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[11px]">
            <button
              onClick={() => setActiveTab('prompt')}
              className={`py-1 rounded-md transition-colors ${
                activeTab === 'prompt' ? 'bg-slate-800 text-slate-100 font-semibold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Shapes & Math
            </button>
            <button
              onClick={() => setActiveTab('draw')}
              className={`py-1 rounded-md transition-colors ${
                activeTab === 'draw' ? 'bg-slate-800 text-slate-100 font-semibold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sketch Pad
            </button>
            <button
              onClick={() => setActiveTab('physics')}
              className={`py-1 rounded-md transition-colors ${
                activeTab === 'physics' ? 'bg-slate-800 text-slate-100 font-semibold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Physics & Color
            </button>
          </div>

          {/* Tab 1: Shape / Math / Prompt Controller */}
          {activeTab === 'prompt' && (
            <div className="space-y-2.5">
              <form onSubmit={handlePromptSubmit} className="flex gap-1.5">
                <input
                  type="text"
                  value={promptInput}
                  onChange={e => setPromptInput(e.target.value)}
                  placeholder='Try "1 + 1 = 2", "Spider-Man mask", "Saturn", "Atom"...'
                  className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  disabled={!promptInput.trim()}
                  className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors disabled:opacity-40"
                >
                  Morph
                </button>
              </form>

              {/* Quick Presets */}
              <div className="space-y-1">
                <span className="text-[10px] text-slate-500 font-mono">Quick Morph Presets:</span>
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: '1 + 1 = 2', val: 'math:1 + 1 = 2' },
                    { label: 'Spider-Man', val: 'spiderman' },
                    { label: 'Saturn', val: 'saturn' },
                    { label: 'Atom', val: 'atom' },
                    { label: 'Infinity', val: 'infinity' },
                    { label: 'Heart', val: 'heart' },
                    { label: 'Galaxy', val: 'galaxy' },
                    { label: '25 × 4 = 100', val: 'math:25 * 4 = 100' },
                    { label: 'Circle', val: 'circle' },
                    { label: 'Star', val: 'star' }
                  ].map(p => (
                    <button
                      key={p.val}
                      onClick={() => onMorphShape(p.val)}
                      className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 text-[10px] transition-colors"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Custom Hand-Drawn Sketch Pad */}
          {activeTab === 'draw' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>Draw any shape below with mouse or touch:</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleClearSketch}
                    className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200"
                    title="Clear Sketch"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200"
                    title="Upload image / drawing"
                  >
                    <Upload className="w-3 h-3" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Drawing Canvas */}
              <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950 relative">
                <canvas
                  ref={sketchCanvasRef}
                  width={340}
                  height={140}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  className="w-full h-[140px] block cursor-crosshair"
                />
                {drawingPoints.length === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-slate-600 text-[11px]">
                    Draw a mask, symbol, or equation here...
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleApplyDrawing}
                disabled={drawingPoints.length < 2}
                className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Morph Particles into My Drawing ({drawingPoints.length} points)</span>
              </button>
            </div>
          )}

          {/* Tab 3: Physics & Color Themes */}
          {activeTab === 'physics' && (
            <div className="space-y-2.5">
              {/* Pointer Interaction Mode */}
              <div>
                <span className="text-[10px] text-slate-500 block mb-1">Mouse Interaction Mode:</span>
                <div className="grid grid-cols-3 gap-1 text-[10px]">
                  {[
                    { id: 'repel', label: 'Repel (Force)' },
                    { id: 'attract', label: 'Attract (Pull)' },
                    { id: 'vortex', label: 'Vortex (Swirl)' }
                  ].map(m => (
                    <button
                      key={m.id}
                      onClick={() => onChangeInteractionMode(m.id as any)}
                      className={`px-2 py-1 rounded border transition-colors ${
                        interactionMode === m.id
                          ? 'bg-sky-950/70 border-sky-600 text-sky-300 font-semibold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Color Theme Selector */}
              <div>
                <span className="text-[10px] text-slate-500 block mb-1">Particle Color Theme:</span>
                <div className="grid grid-cols-3 gap-1 text-[10px]">
                  {[
                    { id: 'auto', label: 'Auto (Adaptive)' },
                    { id: 'spiderman', label: 'Spider Crimson' },
                    { id: 'solar', label: 'Solar Gold' },
                    { id: 'cyber', label: 'Cyber Cyan' },
                    { id: 'plasma', label: 'Plasma Violet' },
                    { id: 'matrix', label: 'Matrix Emerald' }
                  ].map(c => (
                    <button
                      key={c.id}
                      onClick={() => onChangeColorTheme(c.id as any)}
                      className={`px-2 py-1 rounded border transition-colors ${
                        colorTheme === c.id
                          ? 'bg-purple-950/70 border-purple-600 text-purple-300 font-semibold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800/80 text-[10px] text-slate-400">
                <span className="text-slate-300 font-semibold">Tip: </span>
                Click anywhere on the particle canvas to send an explosive kinetic shockwave through the particles!
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
