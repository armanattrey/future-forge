import {
  CASFile,
  FileVersionRecord,
  createCASFile,
  createFileVersion,
  computeCASHash
} from '@edusync/shared';
import { localDB } from './db';
import { networkManager } from './network';
import { syncEngine } from './syncEngine';

export class ClientCASStorage {
  /**
   * Hashes and saves file content into Content-Addressed Storage
   */
  async storeContent(
    name: string,
    content: string,
    mimeType = 'text/plain',
    authorId = 'local-student'
  ): Promise<CASFile> {
    const casFile = createCASFile(name, content, mimeType, authorId);

    // 1. Always persist locally in IndexedDB first (Offline durability)
    await localDB.saveCASFile(casFile);

    // 2. If online, sync to server; if offline, enqueue in Outbox
    if (networkManager.isOnline()) {
      try {
        await networkManager.fetch('/api/files/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: casFile.name,
            content,
            mimeType: casFile.mimeType,
            authorId: casFile.authorId
          })
        });
      } catch (e) {
        console.warn('Could not immediately upload CAS file, queuing to Outbox:', e);
        await syncEngine.enqueue('FILE_CAS_SYNC', casFile, `cas-${casFile.hash}`);
      }
    } else {
      await syncEngine.enqueue('FILE_CAS_SYNC', casFile, `cas-${casFile.hash}`);
    }

    return casFile;
  }

  /**
   * Retrieves file by its SHA-256 content address
   */
  async getFile(hash: string): Promise<CASFile | null> {
    // 1. Check local IndexedDB
    const local = await localDB.getCASFile(hash);
    if (local) return local;

    // 2. Fetch from remote CAS if online
    if (networkManager.isOnline()) {
      try {
        const res = await networkManager.fetch(`/api/files/${hash}`);
        if (res.ok) {
          const data = await res.json();
          if (data.file) {
            await localDB.saveCASFile(data.file);
            return data.file;
          }
        }
      } catch (e) {
        console.warn('Failed to fetch remote CAS file:', e);
      }
    }

    return null;
  }

  /**
   * Creates a version node in the file DAG
   */
  createVersion(
    casFile: CASFile,
    parentHash: string | null,
    versionNumber: number,
    author: string,
    commitMessage: string
  ): FileVersionRecord {
    return createFileVersion(casFile, parentHash, versionNumber, author, commitMessage);
  }
}

export const clientCAS = new ClientCASStorage();
