import { sha256 } from './crypto.js';
import { CASFile, FileVersionRecord } from './types.js';

/**
 * Distributed Content-Addressed Storage (CAS) Utilities
 * Provides cryptographic addressing, de-duplication, and DAG version management.
 */

export function computeCASHash(content: string): string {
  return sha256(content);
}

export function createCASFile(
  name: string,
  content: string,
  mimeType: string,
  authorId: string
): CASFile {
  const hash = computeCASHash(content);
  return {
    hash,
    name,
    mimeType,
    sizeBytes: new TextEncoder().encode(content).length,
    uploadedAt: Date.now(),
    authorId,
    dataUri: `data:${mimeType};utf8,${encodeURIComponent(content)}`
  };
}

export function verifyCASIntegrity(casFile: CASFile, rawContent: string): boolean {
  return computeCASHash(rawContent) === casFile.hash;
}

export function createFileVersion(
  casFile: CASFile,
  parentHash: string | null,
  versionNumber: number,
  author: string,
  commitMessage: string
): FileVersionRecord {
  return {
    version: versionNumber,
    fileHash: casFile.hash,
    fileName: casFile.name,
    sizeBytes: casFile.sizeBytes,
    timestamp: Date.now(),
    author,
    commitMessage: commitMessage.trim() || `Update ${casFile.name} (v${versionNumber})`,
    parentHash
  };
}
