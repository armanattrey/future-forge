import React, { useEffect, useRef } from 'react';
import { ParticleInspectorStats, ParticleShape, ThemeMode } from '../types';

export interface SolarParticleCanvasProps {
  shape: ParticleShape;
  customDrawingPoints?: { x: number; y: number }[] | null;
  interactionMode?: 'repel' | 'attract' | 'vortex' | 'gravity' | 'scatter';
  colorTheme?: 'auto' | 'solar' | 'spiderman' | 'cyber' | 'plasma' | 'matrix';
  audioLevel: number; // 0..1 live voice/speech amplitude
  agentState: 'idle' | 'listening' | 'thinking' | 'speaking';
  theme: ThemeMode;
  onStatsUpdate?: (stats: ParticleInspectorStats) => void;
}

interface Particle {
  x: number;
  y: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  size: number;
  baseAlpha: number;
  phase: number;
  role: 'core' | 'edge' | 'corona' | 'eye' | 'web';
  customColor?: string;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  force: number;
  alpha: number;
}

const PARTICLE_COUNT = 820;

function randNormal(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function sampleSegment(x1: number, y1: number, x2: number, y2: number, spread: number) {
  const t = Math.random();
  return {
    x: x1 + (x2 - x1) * t + randNormal() * spread,
    y: y1 + (y2 - y1) * t + randNormal() * spread
  };
}

function sampleEllipse(cx: number, cy: number, rx: number, ry: number, ringBias: number, spread: number) {
  const angle = Math.random() * Math.PI * 2;
  const r = Math.random() < ringBias ? 0.72 + Math.random() * 0.28 : Math.sqrt(Math.random()) * 0.88;
  return {
    x: cx + Math.cos(angle) * rx * r + randNormal() * spread,
    y: cy + Math.sin(angle) * ry * r + randNormal() * spread
  };
}

/**
 * Universal text / math equation rasterizer.
 * Renders any math or text string onto an offscreen canvas and samples the particle points.
 */
function sampleTextToParticles(text: string, width: number, height: number, targetCount: number): { x: number; y: number; role: 'core' | 'edge' | 'corona' }[] {
  if (typeof document === 'undefined') return [];
  const offscreen = document.createElement('canvas');
  offscreen.width = Math.max(300, Math.floor(width));
  offscreen.height = Math.max(200, Math.floor(height));
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, offscreen.width, offscreen.height);

  // Dynamic font sizing
  const len = text.length;
  const fontSize = len <= 4 ? 120 : len <= 8 ? 88 : len <= 14 ? 64 : len <= 22 ? 46 : 32;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${fontSize}px 'JetBrains Mono', 'SF Pro Display', ui-monospace, system-ui, sans-serif`;
  ctx.fillText(text, offscreen.width / 2, offscreen.height / 2);

  const imgData = ctx.getImageData(0, 0, offscreen.width, offscreen.height);
  const data = imgData.data;
  const whitePixels: { x: number; y: number; isEdge: boolean }[] = [];

  const stride = 2;
  const w = offscreen.width;
  const h = offscreen.height;

  for (let y = 12; y < h - 12; y += stride) {
    for (let x = 12; x < w - 12; x += stride) {
      const idx = (y * w + x) * 4;
      if (data[idx] > 120) {
        const top = data[((y - stride) * w + x) * 4] > 120;
        const bottom = data[((y + stride) * w + x) * 4] > 120;
        const left = data[(y * w + (x - stride)) * 4] > 120;
        const right = data[(y * w + (x + stride)) * 4] > 120;
        const isEdge = !(top && bottom && left && right);
        whitePixels.push({ x, y, isEdge });
      }
    }
  }

  if (whitePixels.length === 0) return [];

  const pts: { x: number; y: number; role: 'core' | 'edge' | 'corona' }[] = [];
  for (let i = 0; i < targetCount; i++) {
    const p = whitePixels[Math.floor(Math.random() * whitePixels.length)];
    pts.push({
      x: p.x + (Math.random() - 0.5) * 2.2,
      y: p.y + (Math.random() - 0.5) * 2.2,
      role: p.isEdge ? 'edge' : 'core'
    });
  }
  return pts;
}

/**
 * Samples iconic Spider-Man mask geometry:
 * - Oval head contour with pointed jaw
 * - Iconic sharp angled almond/triangular eyes (white core, thick black/web border)
 * - Radiating spider-web lines from nose bridge
 * - Connecting concentric web arcs
 */
function sampleSpiderManMask(cx: number, cy: number, scale: number, targetCount: number): { x: number; y: number; role: 'core' | 'edge' | 'corona' | 'eye' | 'web'; customColor?: string }[] {
  const pts: { x: number; y: number; role: 'core' | 'edge' | 'corona' | 'eye' | 'web'; customColor?: string }[] = [];

  for (let i = 0; i < targetCount; i++) {
    const roll = Math.random();

    // 1. Iconic Angled Eyes (26% of particles)
    if (roll < 0.26) {
      const isRight = Math.random() < 0.5;
      const sign = isRight ? 1 : -1;
      const eyeCx = cx + sign * scale * 0.32;
      const eyeCy = cy - scale * 0.08;

      // Triangular sharp points of the eye
      const p1 = { x: eyeCx - sign * scale * 0.22, y: eyeCy + scale * 0.16 }; // outer bottom tip
      const p2 = { x: eyeCx + sign * scale * 0.16, y: eyeCy - scale * 0.14 }; // upper bridge tip
      const p3 = { x: eyeCx + sign * scale * 0.04, y: eyeCy + scale * 0.18 }; // inner bottom tip

      const isBorder = Math.random() < 0.42;
      if (isBorder) {
        // Thick black/dark border around the eye
        const e = Math.random() < 0.4 ? 0 : Math.random() < 0.5 ? 1 : 2;
        const [a, b] = e === 0 ? [p1, p2] : e === 1 ? [p2, p3] : [p3, p1];
        const sp = sampleSegment(a.x, a.y, b.x, b.y, scale * 0.035);
        pts.push({ ...sp, role: 'web', customColor: '#0F172A' });
      } else {
        // Glowing white eye interior
        let r1 = Math.random();
        let r2 = Math.random();
        if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        const ex = p1.x + r1 * (p2.x - p1.x) + r2 * (p3.x - p1.x);
        const ey = p1.y + r1 * (p2.y - p1.y) + r2 * (p3.y - p1.y);
        pts.push({ x: ex + randNormal() * scale * 0.02, y: ey + randNormal() * scale * 0.02, role: 'eye', customColor: '#FFFFFF' });
      }
      continue;
    }

    // 2. Head & Jaw Outer Contour (28% of particles)
    if (roll < 0.54) {
      const angle = Math.random() * Math.PI * 2;
      // Oval with slightly tapered jaw towards bottom
      const rx = scale * 0.78;
      const ry = scale * 0.98;
      const jawTaper = Math.sin(angle) > 0 ? 1 - Math.sin(angle) * 0.18 : 1;
      const dist = scale * (0.85 + randNormal() * 0.04) * jawTaper;
      pts.push({
        x: cx + Math.cos(angle) * (rx / scale) * dist,
        y: cy + Math.sin(angle) * (ry / scale) * dist,
        role: 'edge',
        customColor: '#DC2626'
      });
      continue;
    }

    // 3. Web Radials & Cross Arcs (26% of particles)
    if (roll < 0.80) {
      const bridge = { x: cx, y: cy - scale * 0.04 };
      const webLines = 10;
      const k = Math.floor(Math.random() * webLines);
      const theta = (k * Math.PI * 2) / webLines;
      const maxR = scale * (0.4 + Math.random() * 0.45);
      const t = Math.random();
      const wx = bridge.x + Math.cos(theta) * maxR * t + randNormal() * scale * 0.018;
      const wy = bridge.y + Math.sin(theta) * maxR * t + randNormal() * scale * 0.018;
      pts.push({ x: wx, y: wy, role: 'web', customColor: '#7F1D1D' });
      continue;
    }

    // 4. Crimson Mask Core Fill (remaining 20%)
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * scale * 0.72;
    pts.push({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r * 1.15,
      role: 'core',
      customColor: '#EF4444'
    });
  }

  return pts;
}

/**
 * Samples custom hand-drawn sketch points into particle target coordinates.
 */
function sampleCustomDrawing(points: { x: number; y: number }[], cx: number, cy: number, scale: number, targetCount: number) {
  if (points.length < 2) return [];

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const dWidth = Math.max(1, maxX - minX);
  const dHeight = Math.max(1, maxY - minY);
  const targetSize = scale * 1.7;
  const s = Math.min(targetSize / dWidth, targetSize / dHeight);
  const dMidX = (minX + maxX) / 2;
  const dMidY = (minY + maxY) / 2;

  const pts: { x: number; y: number; role: 'core' | 'edge' | 'corona' }[] = [];
  for (let i = 0; i < targetCount; i++) {
    // Pick segment along the drawn stroke
    const idx = Math.floor(Math.random() * (points.length - 1));
    const p1 = points[idx];
    const p2 = points[idx + 1];
    const t = Math.random();
    const rawX = p1.x + (p2.x - p1.x) * t;
    const rawY = p1.y + (p2.y - p1.y) * t;

    const px = cx + (rawX - dMidX) * s + randNormal() * scale * 0.025;
    const py = cy + (rawY - dMidY) * s + randNormal() * scale * 0.025;

    pts.push({
      x: px,
      y: py,
      role: Math.random() < 0.6 ? 'edge' : 'core'
    });
  }

  return pts;
}

/**
 * Samples universal shapes, math, iconic presets, or drawings.
 */
function sampleShapeTargets(
  shape: ParticleShape,
  cx: number,
  cy: number,
  scale: number,
  canvasWidth: number,
  canvasHeight: number,
  customDrawing?: { x: number; y: number }[] | null
): { x: number; y: number; role: 'core' | 'edge' | 'corona' | 'eye' | 'web'; customColor?: string }[] {
  // 1. Custom User Drawing
  if (customDrawing && customDrawing.length >= 2) {
    const drawn = sampleCustomDrawing(customDrawing, cx, cy, scale, PARTICLE_COUNT);
    if (drawn.length > 0) return drawn;
  }

  // 2. Math Equation or Custom Text (format: "math:1 + 1 = 2" or "text:SPIDER-MAN" or direct math like "1 + 1 = 2")
  const isExplicitMath = shape.startsWith('math:') || shape.startsWith('text:') || shape.startsWith('custom:');
  const isDirectEquation = /^\s*\d+[\s\+\-\*\/\^x×÷=]+\d+/.test(shape);
  if (isExplicitMath || isDirectEquation) {
    const rawContent = isExplicitMath ? shape.split(':')[1] : shape;
    const textPts = sampleTextToParticles(rawContent.trim(), canvasWidth, canvasHeight, PARTICLE_COUNT);
    if (textPts.length > 0) return textPts;
  }

  // 3. Spider-Man Mask
  if (shape === 'spiderman' || shape.toLowerCase().includes('spider')) {
    return sampleSpiderManMask(cx, cy, scale, PARTICLE_COUNT);
  }

  // 4. Saturn
  if (shape === 'saturn' || shape.toLowerCase().includes('saturn') || shape.toLowerCase().includes('planet')) {
    const pts: { x: number; y: number; role: 'core' | 'edge' | 'corona'; customColor?: string }[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      if (Math.random() < 0.52) {
        // Tilted Elliptical Rings
        const a = Math.random() * Math.PI * 2;
        const ringR = scale * (0.85 + Math.random() * 0.45);
        const tilt = -0.42; // ~24 deg tilt
        const rx = Math.cos(a) * ringR * 1.25;
        const ry = Math.sin(a) * ringR * 0.38;
        const rotX = rx * Math.cos(tilt) - ry * Math.sin(tilt);
        const rotY = rx * Math.sin(tilt) + ry * Math.cos(tilt);
        pts.push({ x: cx + rotX, y: cy + rotY, role: 'edge', customColor: '#F59E0B' });
      } else {
        // Central Planet Sphere
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * scale * 0.48;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, role: 'core', customColor: '#FDE68A' });
      }
    }
    return pts;
  }

  // 5. Atom & Quantum Orbits
  if (shape === 'atom' || shape.toLowerCase().includes('atom') || shape.toLowerCase().includes('quantum')) {
    const pts: { x: number; y: number; role: 'core' | 'edge' | 'corona'; customColor?: string }[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      if (Math.random() < 0.28) {
        // Dense Central Nucleus
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * scale * 0.22;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, role: 'core', customColor: '#EC4899' });
      } else {
        // 3 Orbital Ellipses (0, 60, 120 deg)
        const orbitIdx = Math.floor(Math.random() * 3);
        const tilt = (orbitIdx * Math.PI) / 3;
        const a = Math.random() * Math.PI * 2;
        const rx = Math.cos(a) * scale * 0.95;
        const ry = Math.sin(a) * scale * 0.34;
        const rotX = rx * Math.cos(tilt) - ry * Math.sin(tilt);
        const rotY = rx * Math.sin(tilt) + ry * Math.cos(tilt);
        pts.push({ x: cx + rotX, y: cy + rotY, role: 'edge', customColor: '#38BDF8' });
      }
    }
    return pts;
  }

  // 6. Infinity Lemniscate
  if (shape === 'infinity' || shape.toLowerCase().includes('infinity')) {
    const pts: { x: number; y: number; role: 'core' | 'edge' | 'corona' }[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const t = Math.random() * Math.PI * 2;
      const denom = 1 + Math.sin(t) * Math.sin(t);
      const a = scale * 1.05;
      const x = cx + (a * Math.cos(t)) / denom + randNormal() * scale * 0.04;
      const y = cy + (a * Math.sin(t) * Math.cos(t)) / denom + randNormal() * scale * 0.04;
      pts.push({ x, y, role: Math.random() < 0.6 ? 'edge' : 'core' });
    }
    return pts;
  }

  // 7. Cardioid Heart
  if (shape === 'heart' || shape.toLowerCase().includes('heart') || shape.toLowerCase().includes('love')) {
    const pts: { x: number; y: number; role: 'core' | 'edge' | 'corona'; customColor?: string }[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const t = Math.random() * Math.PI * 2;
      const isEdge = Math.random() < 0.65;
      const r = isEdge ? 1 : Math.sqrt(Math.random());
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      const s = (scale * 0.052) * r;
      pts.push({
        x: cx + hx * s + randNormal() * scale * 0.02,
        y: cy + hy * s + scale * 0.08 + randNormal() * scale * 0.02,
        role: isEdge ? 'edge' : 'core',
        customColor: '#F43F5E'
      });
    }
    return pts;
  }

  // 8. Spiral Galaxy
  if (shape === 'galaxy' || shape.toLowerCase().includes('galaxy') || shape.toLowerCase().includes('spiral')) {
    const pts: { x: number; y: number; role: 'core' | 'edge' | 'corona'; customColor?: string }[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const arm = Math.floor(Math.random() * 3);
      const t = Math.random();
      const angle = t * Math.PI * 3 + (arm * Math.PI * 2) / 3;
      const dist = scale * Math.pow(t, 0.75) * 1.1;
      pts.push({
        x: cx + Math.cos(angle) * dist + randNormal() * scale * 0.06,
        y: cy + Math.sin(angle) * dist + randNormal() * scale * 0.06,
        role: t < 0.25 ? 'core' : 'edge',
        customColor: '#A855F7'
      });
    }
    return pts;
  }

  // Fallback to geometric presets
  const pts: { x: number; y: number; role: 'core' | 'edge' | 'corona' }[] = [];
  const softSpread = scale * 0.045;

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    if (i >= PARTICLE_COUNT * 0.92) {
      const a = Math.random() * Math.PI * 2;
      const dist = scale * (0.95 + Math.random() * 0.75);
      pts.push({ x: cx + Math.cos(a) * dist, y: cy + Math.sin(a) * dist, role: 'corona' });
      continue;
    }

    const isEdge = Math.random() < 0.56;

    if (shape === 'triangle') {
      const v = [0, 1, 2].map(k => {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 3;
        return { x: cx + Math.cos(a) * scale * 0.98, y: cy + Math.sin(a) * scale * 0.98 + scale * 0.1 };
      });
      if (isEdge) {
        const e = Math.floor(Math.random() * 3);
        pts.push({ ...sampleSegment(v[e].x, v[e].y, v[(e + 1) % 3].x, v[(e + 1) % 3].y, softSpread), role: 'edge' });
      } else {
        let r1 = Math.random();
        let r2 = Math.random();
        if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        const x = v[0].x + r1 * (v[1].x - v[0].x) + r2 * (v[2].x - v[0].x);
        const y = v[0].y + r1 * (v[1].y - v[0].y) + r2 * (v[2].y - v[0].y);
        pts.push({ x: x + randNormal() * softSpread * 0.5, y: y + randNormal() * softSpread * 0.5, role: 'core' });
      }
    } else if (shape === 'square') {
      const half = scale * 0.74;
      const corners = [
        { x: cx - half, y: cy - half },
        { x: cx + half, y: cy - half },
        { x: cx + half, y: cy + half },
        { x: cx - half, y: cy + half }
      ];
      if (isEdge) {
        const e = Math.floor(Math.random() * 4);
        pts.push({ ...sampleSegment(corners[e].x, corners[e].y, corners[(e + 1) % 4].x, corners[(e + 1) % 4].y, softSpread), role: 'edge' });
      } else {
        pts.push({ x: cx + (Math.random() * 2 - 1) * half * 0.92, y: cy + (Math.random() * 2 - 1) * half * 0.92, role: 'core' });
      }
    } else if (shape === 'star') {
      const outerR = scale * 0.98;
      const innerR = scale * 0.42;
      const verts: { x: number; y: number }[] = [];
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const r = k % 2 === 0 ? outerR : innerR;
        verts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      if (isEdge) {
        const e = Math.floor(Math.random() * 10);
        pts.push({ ...sampleSegment(verts[e].x, verts[e].y, verts[(e + 1) % 10].x, verts[(e + 1) % 10].y, softSpread * 0.85), role: 'edge' });
      } else {
        const e = Math.floor(Math.random() * 10);
        const t = Math.random();
        const u = Math.sqrt(Math.random());
        const px = verts[e].x + (verts[(e + 1) % 10].x - verts[e].x) * t;
        const py = verts[e].y + (verts[(e + 1) % 10].y - verts[e].y) * t;
        pts.push({ x: cx + (px - cx) * u + randNormal() * softSpread * 0.4, y: cy + (py - cy) * u + randNormal() * softSpread * 0.4, role: 'core' });
      }
    } else if (shape === 'umbrella') {
      const rRoll = Math.random();
      if (rRoll < 0.68) {
        const angle = Math.PI + Math.random() * Math.PI;
        const r = isEdge ? scale * (0.86 + randNormal() * 0.05) : scale * (0.3 + Math.random() * 0.56);
        const scallop = Math.abs(Math.sin((angle - Math.PI) * 3)) * scale * 0.06;
        pts.push({ x: cx + Math.cos(angle) * r, y: cy - scale * 0.05 + Math.sin(angle) * r * 0.85 + (isEdge ? scallop : 0), role: isEdge ? 'edge' : 'core' });
      } else if (rRoll < 0.80) {
        pts.push({ ...sampleSegment(cx - scale * 0.86, cy - scale * 0.05, cx + scale * 0.86, cy - scale * 0.05, softSpread * 0.7), role: 'edge' });
      } else if (rRoll < 0.93) {
        pts.push({ ...sampleSegment(cx, cy - scale * 0.12, cx, cy + scale * 0.72, softSpread * 0.45), role: 'core' });
      } else {
        const a = Math.random() * Math.PI;
        const hr = scale * 0.14;
        pts.push({ x: cx - hr + Math.cos(a) * hr + randNormal() * softSpread * 0.4, y: cy + scale * 0.72 + Math.sin(a) * hr + randNormal() * softSpread * 0.4, role: 'edge' });
      }
    } else if (shape === 'human' || shape === 'human_male' || shape === 'human_female') {
      const isMale = shape === 'human_male';
      const isFemale = shape === 'human_female';
      const part = Math.random();
      if (part < 0.14) {
        pts.push({ ...sampleEllipse(cx, cy - scale * 0.76, scale * 0.15, scale * 0.17, 0.5, softSpread * 0.45), role: isEdge ? 'edge' : 'core' });
      } else if (part < 0.44) {
        const shoulderW = isMale ? scale * 0.38 : isFemale ? scale * 0.25 : scale * 0.31;
        const waistW = isMale ? scale * 0.25 : isFemale ? scale * 0.17 : scale * 0.22;
        const hipW = isMale ? scale * 0.26 : isFemale ? scale * 0.34 : scale * 0.27;
        const t = Math.random();
        const y = cy - scale * 0.54 + t * scale * 0.62;
        const halfW = t < 0.6 ? shoulderW * (1 - t / 0.6) + waistW * (t / 0.6) : waistW * (1 - (t - 0.6) / 0.4) + hipW * ((t - 0.6) / 0.4);
        const xOff = isEdge ? (Math.random() < 0.5 ? -1 : 1) * halfW + randNormal() * softSpread * 0.5 : (Math.random() * 2 - 1) * halfW * 0.9;
        pts.push({ x: cx + xOff, y: y + randNormal() * softSpread * 0.4, role: isEdge ? 'edge' : 'core' });
      } else if (part < 0.64) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const sx = cx + side * (isMale ? scale * 0.37 : isFemale ? scale * 0.25 : scale * 0.31);
        const sy = cy - scale * 0.50;
        const ex = cx + side * (isMale ? scale * 0.48 : isFemale ? scale * 0.38 : scale * 0.42);
        const ey = cy + scale * 0.12;
        pts.push({ ...sampleSegment(sx, sy, ex, ey, softSpread * 0.55), role: isEdge ? 'edge' : 'core' });
      } else {
        const side = Math.random() < 0.5 ? -1 : 1;
        const hipX = cx + side * (isFemale ? scale * 0.13 : scale * 0.14);
        const footX = cx + side * (isMale ? scale * 0.20 : isFemale ? scale * 0.14 : scale * 0.17);
        pts.push({ ...sampleSegment(hipX, cy + scale * 0.08, footX, cy + scale * 0.92, softSpread * 0.65), role: isEdge ? 'edge' : 'core' });
      }
    } else {
      // Default: Cosmic Solar Circle
      const a = Math.random() * Math.PI * 2;
      const r = isEdge ? scale * (0.76 + randNormal() * 0.085) : scale * Math.sqrt(Math.random()) * 0.78;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, role: isEdge ? 'edge' : 'core' });
    }
  }

  return pts;
}

export const SolarParticleCanvas: React.FC<SolarParticleCanvasProps> = ({
  shape,
  customDrawingPoints,
  interactionMode = 'repel',
  colorTheme = 'auto',
  audioLevel,
  agentState,
  theme,
  onStatsUpdate
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const shockwavesRef = useRef<Shockwave[]>([]);
  const mouseRef = useRef<{ x: number; y: number; isDown: boolean; active: boolean }>({ x: 0, y: 0, isDown: false, active: false });

  const audioRef = useRef(audioLevel);
  const stateRef = useRef(agentState);
  const themeRef = useRef(theme);
  const shapeRef = useRef(shape);
  const modeRef = useRef(interactionMode);
  const colorThemeRef = useRef(colorTheme);
  const drawingRef = useRef(customDrawingPoints);

  audioRef.current = audioLevel;
  stateRef.current = agentState;
  themeRef.current = theme;
  shapeRef.current = shape;
  modeRef.current = interactionMode;
  colorThemeRef.current = colorTheme;
  drawingRef.current = customDrawingPoints;

  // Re-sample targets whenever shape or custom drawing changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const scale = Math.min(rect.width, rect.height) * 0.35;
    const targets = sampleShapeTargets(shape, cx, cy, scale, rect.width, rect.height, customDrawingPoints);

    if (particlesRef.current.length === 0) {
      particlesRef.current = targets.map(t => ({
        x: cx + (Math.random() - 0.5) * rect.width * 0.8,
        y: cy + (Math.random() - 0.5) * rect.height * 0.8,
        tx: t.x,
        ty: t.y,
        vx: 0,
        vy: 0,
        size: t.role === 'corona' ? 1.1 + Math.random() * 1.0 : t.role === 'edge' ? 1.4 + Math.random() * 1.3 : 1.7 + Math.random() * 1.5,
        baseAlpha: t.role === 'corona' ? 0.15 : t.role === 'edge' ? 0.42 : 0.68,
        phase: Math.random() * Math.PI * 2,
        role: t.role,
        customColor: t.customColor
      }));
    } else {
      particlesRef.current.forEach((p, idx) => {
        const t = targets[idx % targets.length];
        p.tx = t.x;
        p.ty = t.y;
        p.role = t.role;
        p.customColor = t.customColor;
      });
    }
  }, [shape, customDrawingPoints]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle mouse/touch events for interactive physics
    const onPointerMove = (e: MouseEvent | TouchEvent) => {
      const rect = canvas.getBoundingClientRect();
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      mouseRef.current.x = clientX - rect.left;
      mouseRef.current.y = clientY - rect.top;
      mouseRef.current.active = true;
    };

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const rect = canvas.getBoundingClientRect();
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      mouseRef.current.x = px;
      mouseRef.current.y = py;
      mouseRef.current.isDown = true;
      mouseRef.current.active = true;

      // Click shockwave pulse
      shockwavesRef.current.push({
        x: px,
        y: py,
        radius: 4,
        maxRadius: Math.min(rect.width, rect.height) * 0.45,
        force: 38,
        alpha: 1.0
      });
    };

    const onPointerUp = () => {
      mouseRef.current.isDown = false;
    };

    const onPointerLeave = () => {
      mouseRef.current.active = false;
      mouseRef.current.isDown = false;
    };

    canvas.addEventListener('mousemove', onPointerMove);
    canvas.addEventListener('mousedown', onPointerDown);
    window.addEventListener('mouseup', onPointerUp);
    canvas.addEventListener('mouseleave', onPointerLeave);
    canvas.addEventListener('touchmove', onPointerMove, { passive: true });
    canvas.addEventListener('touchstart', onPointerDown, { passive: true });
    window.addEventListener('touchend', onPointerUp);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const scale = Math.min(rect.width, rect.height) * 0.35;
      const targets = sampleShapeTargets(shapeRef.current, cx, cy, scale, rect.width, rect.height, drawingRef.current);

      if (particlesRef.current.length === 0) {
        particlesRef.current = targets.map(t => ({
          x: t.x,
          y: t.y,
          tx: t.x,
          ty: t.y,
          vx: 0,
          vy: 0,
          size: t.role === 'corona' ? 1.1 + Math.random() * 1.0 : t.role === 'edge' ? 1.4 + Math.random() * 1.3 : 1.7 + Math.random() * 1.5,
          baseAlpha: t.role === 'corona' ? 0.15 : t.role === 'edge' ? 0.42 : 0.68,
          phase: Math.random() * Math.PI * 2,
          role: t.role,
          customColor: t.customColor
        }));
      } else {
        particlesRef.current.forEach((p, idx) => {
          const t = targets[idx % targets.length];
          p.tx = t.x;
          p.ty = t.y;
          p.role = t.role;
          p.customColor = t.customColor;
        });
      }
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let time = 0;
    let lastStatsTime = 0;
    let frameCount = 0;
    let fps = 60;
    let lastFpsTime = performance.now();

    const animate = () => {
      time += 0.022;
      frameCount++;
      const now = performance.now();
      if (now - lastFpsTime >= 500) {
        fps = Math.round((frameCount * 1000) / (now - lastFpsTime));
        frameCount = 0;
        lastFpsTime = now;
      }

      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      const isLight = themeRef.current === 'light';
      const audio = audioRef.current;
      const mode = stateRef.current;
      const pMode = modeRef.current;
      const currentTheme = colorThemeRef.current;
      const currentShape = shapeRef.current;

      // Determine active color theme
      const effectiveTheme: 'solar' | 'spiderman' | 'cyber' | 'plasma' | 'matrix' =
        currentTheme !== 'auto'
          ? currentTheme
          : currentShape === 'spiderman' || currentShape.includes('spider')
          ? 'spiderman'
          : currentShape.startsWith('math:') || currentShape.startsWith('text:') || currentShape === 'atom'
          ? 'cyber'
          : currentShape === 'heart'
          ? 'spiderman'
          : currentShape === 'galaxy'
          ? 'plasma'
          : 'solar';

      // Background ambient clear with soft radial vignette
      ctx.fillStyle = isLight ? '#F3F4F6' : '#05070B';
      ctx.fillRect(0, 0, w, h);

      const glowRadius = Math.min(w, h) * (0.45 + audio * 0.14);
      const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowRadius);
      if (isLight) {
        bgGrad.addColorStop(0, `rgba(100, 116, 139, ${0.09 + audio * 0.08})`);
        bgGrad.addColorStop(1, 'rgba(243, 244, 246, 0)');
      } else {
        if (effectiveTheme === 'spiderman') {
          bgGrad.addColorStop(0, `rgba(220, 38, 38, ${0.11 + audio * 0.12})`);
          bgGrad.addColorStop(0.6, `rgba(30, 41, 59, 0.04)`);
        } else if (effectiveTheme === 'cyber') {
          bgGrad.addColorStop(0, `rgba(14, 165, 233, ${0.09 + audio * 0.10})`);
          bgGrad.addColorStop(0.6, `rgba(15, 23, 42, 0.04)`);
        } else if (effectiveTheme === 'plasma') {
          bgGrad.addColorStop(0, `rgba(168, 85, 247, ${0.10 + audio * 0.10})`);
          bgGrad.addColorStop(0.6, `rgba(15, 23, 42, 0.04)`);
        } else if (effectiveTheme === 'matrix') {
          bgGrad.addColorStop(0, `rgba(34, 197, 94, ${0.09 + audio * 0.10})`);
          bgGrad.addColorStop(0.6, `rgba(6, 78, 59, 0.04)`);
        } else {
          bgGrad.addColorStop(0, `rgba(234, 179, 8, ${0.08 + audio * 0.11})`);
          bgGrad.addColorStop(0.55, `rgba(148, 163, 184, 0.03)`);
        }
        bgGrad.addColorStop(1, 'rgba(5, 7, 11, 0)');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Physics params
      const spring = mode === 'thinking' ? 0.062 : 0.046;
      const damping = 0.83;
      const energyBoost = audio * 30 + (mode === 'speaking' ? 8 : mode === 'listening' ? 6 : mode === 'thinking' ? 10 : 2);

      // Expand & draw active shockwaves
      for (let i = shockwavesRef.current.length - 1; i >= 0; i--) {
        const sw = shockwavesRef.current[i];
        sw.radius += 12;
        sw.alpha *= 0.91;
        if (sw.radius >= sw.maxRadius || sw.alpha <= 0.02) {
          shockwavesRef.current.splice(i, 1);
        } else {
          ctx.strokeStyle = effectiveTheme === 'spiderman'
            ? `rgba(239, 68, 68, ${sw.alpha * 0.5})`
            : effectiveTheme === 'cyber'
            ? `rgba(56, 189, 248, ${sw.alpha * 0.5})`
            : `rgba(250, 204, 21, ${sw.alpha * 0.4})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      const mouse = mouseRef.current;
      let sumX = 0, sumY = 0;

      for (const p of particlesRef.current) {
        // Natural organic breathing drift
        const driftX = Math.cos(time * 1.15 + p.phase) * (p.role === 'corona' ? 9 : 2.5);
        const driftY = Math.sin(time * 0.95 + p.phase * 1.3) * (p.role === 'corona' ? 9 : 2.5);

        // Radial audio pulsation
        const dxCenter = p.tx - cx;
        const dyCenter = p.ty - cy;
        const distCenter = Math.hypot(dxCenter, dyCenter) || 1;
        const pulseMag = (energyBoost * (p.role === 'corona' ? 1.5 : 0.55)) * Math.sin(time * 2.4 + p.phase);
        let targetX = p.tx + driftX + (dxCenter / distCenter) * pulseMag * 0.35;
        let targetY = p.ty + driftY + (dyCenter / distCenter) * pulseMag * 0.35;

        // Pointer Interaction Physics
        if (mouse.active) {
          const dxMouse = p.x - mouse.x;
          const dyMouse = p.y - mouse.y;
          const distMouse = Math.hypot(dxMouse, dyMouse) || 1;

          if (pMode === 'repel' && distMouse < 140) {
            const push = (1 - distMouse / 140) * 44;
            p.vx += (dxMouse / distMouse) * push * 0.18;
            p.vy += (dyMouse / distMouse) * push * 0.18;
          } else if (pMode === 'attract' && distMouse < 220) {
            const pull = (1 - distMouse / 220) * 36;
            p.vx -= (dxMouse / distMouse) * pull * 0.16;
            p.vy -= (dyMouse / distMouse) * pull * 0.16;
          } else if (pMode === 'vortex' && distMouse < 180) {
            const tangentialX = -dyMouse / distMouse;
            const tangentialY = dxMouse / distMouse;
            const spin = (1 - distMouse / 180) * 28;
            p.vx += tangentialX * spin * 0.22;
            p.vy += tangentialY * spin * 0.22;
          }
        }

        // Apply shockwave kinetic impulses
        for (const sw of shockwavesRef.current) {
          const dxSw = p.x - sw.x;
          const dySw = p.y - sw.y;
          const distSw = Math.hypot(dxSw, dySw) || 1;
          const diff = Math.abs(distSw - sw.radius);
          if (diff < 45) {
            const impulse = (1 - diff / 45) * sw.force * sw.alpha;
            p.vx += (dxSw / distSw) * impulse * 0.25;
            p.vy += (dySw / distSw) * impulse * 0.25;
          }
        }

        // Spring + Damping Euler integration
        p.vx = (p.vx + (targetX - p.x) * spring) * damping;
        p.vy = (p.vy + (targetY - p.y) * spring) * damping;
        p.x += p.vx;
        p.y += p.vy;

        sumX += p.x;
        sumY += p.y;

        // Particle rendering & theme aesthetics
        const shimmer = 0.78 + 0.22 * Math.sin(time * 2.2 + p.phase);
        const alpha = Math.min(0.98, p.baseAlpha * shimmer + audio * 0.25);
        const radius = p.size + audio * (p.role === 'eye' ? 1.4 : p.role === 'core' ? 1.1 : 0.6);

        if (p.customColor) {
          ctx.fillStyle = p.customColor;
        } else if (isLight) {
          ctx.fillStyle = p.role === 'core'
            ? `rgba(15, 23, 42, ${alpha})`
            : p.role === 'edge'
            ? `rgba(51, 65, 85, ${alpha * 0.85})`
            : `rgba(100, 116, 139, ${alpha * 0.7})`;
        } else {
          if (effectiveTheme === 'spiderman') {
            ctx.fillStyle = p.role === 'eye'
              ? `rgba(255, 255, 255, ${alpha})`
              : p.role === 'web'
              ? `rgba(30, 41, 59, ${alpha * 0.95})`
              : p.role === 'edge'
              ? `rgba(239, 68, 68, ${alpha})`
              : `rgba(220, 38, 38, ${alpha * 0.88})`;
          } else if (effectiveTheme === 'cyber') {
            ctx.fillStyle = p.role === 'core'
              ? `rgba(240, 249, 255, ${alpha})`
              : p.role === 'edge'
              ? `rgba(56, 189, 248, ${alpha * 0.95})`
              : `rgba(14, 165, 233, ${alpha * 0.75})`;
          } else if (effectiveTheme === 'plasma') {
            ctx.fillStyle = p.role === 'core'
              ? `rgba(253, 244, 255, ${alpha})`
              : p.role === 'edge'
              ? `rgba(192, 132, 252, ${alpha * 0.95})`
              : `rgba(168, 85, 247, ${alpha * 0.75})`;
          } else if (effectiveTheme === 'matrix') {
            ctx.fillStyle = p.role === 'core'
              ? `rgba(240, 253, 244, ${alpha})`
              : p.role === 'edge'
              ? `rgba(74, 222, 128, ${alpha * 0.95})`
              : `rgba(34, 197, 94, ${alpha * 0.75})`;
          } else {
            // Warm solar aesthetic
            ctx.fillStyle = p.role === 'core'
              ? `rgba(254, 249, 195, ${alpha})`
              : p.role === 'edge'
              ? `rgba(250, 204, 21, ${alpha * 0.9})`
              : `rgba(202, 138, 4, ${alpha * 0.75})`;
          }
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Throttled Particle Inspector Telemetry update (every 250ms)
      if (onStatsUpdate && now - lastStatsTime > 250) {
        lastStatsTime = now;
        const total = particlesRef.current.length;
        const meanX = total > 0 ? sumX / total : cx;
        const meanY = total > 0 ? sumY / total : cy;
        let sumDispersion = 0;
        for (const p of particlesRef.current) {
          sumDispersion += Math.hypot(p.x - meanX, p.y - meanY);
        }
        const dispersion = total > 0 ? Math.round(sumDispersion / total) : 0;

        onStatsUpdate({
          totalParticles: total,
          activeShape: shapeRef.current,
          fps,
          centroidX: Math.round(meanX),
          centroidY: Math.round(meanY),
          dispersion,
          interactionMode: modeRef.current,
          colorTheme: effectiveTheme,
          isMorphing: Math.abs(particlesRef.current[0]?.vx || 0) > 0.4
        });
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('mousemove', onPointerMove);
      canvas.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('mouseup', onPointerUp);
      canvas.removeEventListener('mouseleave', onPointerLeave);
      canvas.removeEventListener('touchmove', onPointerMove);
      canvas.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('touchend', onPointerUp);
    };
  }, [onStatsUpdate]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block cursor-crosshair select-none"
      aria-label={`Interactive solar particle visualizer in ${shape} form`}
    />
  );
};
