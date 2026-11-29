/**
 * Differential Binary Delta Sync (Rabin-Karp Rolling Hash Chunking)
 * Splits payloads into content-defined chunks and computes compact deltas
 * so only modified chunks need to be transmitted over low-bandwidth links.
 */

import { sha256 } from '@edusync/shared';

export interface ChunkDescriptor {
  index: number;
  offset: number;
  length: number;
  hash: string;
}

export interface DeltaOperation {
  type: 'COPY' | 'INSERT';
  chunkHash?: string;
  offset?: number;
  length: number;
  data?: string;
}

export interface DeltaPacket {
  baseSize: number;
  targetSize: number;
  reusedBytes: number;
  insertedBytes: number;
  savingsPercent: number;
  operations: DeltaOperation[];
}

const MIN_CHUNK = 64;
const AVG_CHUNK_MASK = 0x7f; // ~128B average chunk for text/code payloads
const MAX_CHUNK = 512;
const PRIME_BASE = 257;
const MOD = 1000000007;

export function chunkContent(content: string): { chunks: ChunkDescriptor[]; rawChunks: string[] } {
  const chunks: ChunkDescriptor[] = [];
  const rawChunks: string[] = [];
  if (!content) return { chunks, rawChunks };

  let start = 0;
  let rolling = 0;

  for (let i = 0; i < content.length; i++) {
    const code = content.charCodeAt(i);
    rolling = (rolling * PRIME_BASE + code) % MOD;
    const len = i - start + 1;

    const isBoundary =
      len >= MAX_CHUNK ||
      (len >= MIN_CHUNK && (rolling & AVG_CHUNK_MASK) === 0) ||
      i === content.length - 1;

    if (isBoundary) {
      const slice = content.slice(start, i + 1);
      chunks.push({
        index: chunks.length,
        offset: start,
        length: slice.length,
        hash: sha256(slice)
      });
      rawChunks.push(slice);
      start = i + 1;
      rolling = 0;
    }
  }

  return { chunks, rawChunks };
}

export function createDelta(baseContent: string, targetContent: string): DeltaPacket {
  const base = chunkContent(baseContent);
  const target = chunkContent(targetContent);

  const baseMap = new Map<string, ChunkDescriptor>();
  for (const c of base.chunks) {
    if (!baseMap.has(c.hash)) {
      baseMap.set(c.hash, c);
    }
  }

  const operations: DeltaOperation[] = [];
  let reusedBytes = 0;
  let insertedBytes = 0;

  for (let i = 0; i < target.chunks.length; i++) {
    const tChunk = target.chunks[i];
    const match = baseMap.get(tChunk.hash);
    if (match) {
      operations.push({
        type: 'COPY',
        chunkHash: match.hash,
        offset: match.offset,
        length: match.length
      });
      reusedBytes += match.length;
    } else {
      const data = target.rawChunks[i];
      operations.push({
        type: 'INSERT',
        length: data.length,
        data
      });
      insertedBytes += data.length;
    }
  }

  const targetSize = targetContent.length;
  const savingsPercent = targetSize > 0 ? Math.round((reusedBytes / targetSize) * 100) : 0;

  return {
    baseSize: baseContent.length,
    targetSize,
    reusedBytes,
    insertedBytes,
    savingsPercent,
    operations
  };
}

export function applyDelta(baseContent: string, delta: DeltaPacket): string {
  const base = chunkContent(baseContent);
  const hashToRaw = new Map<string, string>();
  base.chunks.forEach((c, idx) => {
    if (!hashToRaw.has(c.hash)) {
      hashToRaw.set(c.hash, base.rawChunks[idx]);
    }
  });

  return delta.operations
    .map(op => {
      if (op.type === 'COPY' && op.chunkHash) {
        return hashToRaw.get(op.chunkHash) ?? '';
      }
      return op.data ?? '';
    })
    .join('');
}
