import { localDB } from './db';
import { networkManager } from './network';
import { SyncQueueItem } from '@edusync/shared';

type SyncListener = (queue: SyncQueueItem[], isSyncing: boolean) => void;

export class ClientSyncEngine {
  private isSyncing: boolean = false;
  private intervalTimer: any = null;
  private listeners: Set<SyncListener> = new Set();

  constructor() {
    // Listen to network transitions: automatically trigger sync when online
    networkManager.subscribe(isOnline => {
      if (isOnline) {
        this.processQueue();
      }
    });

    // Background interval check every 5 seconds
    this.intervalTimer = setInterval(() => {
      if (networkManager.isOnline() && !this.isSyncing) {
        this.processQueue();
      }
    }, 5000);
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    this.notify();
    return () => this.listeners.delete(listener);
  }

  private async notify() {
    const queue = await localDB.getOutboxItems();
    this.listeners.forEach(fn => fn(queue, this.isSyncing));
  }

  public async getQueue(): Promise<SyncQueueItem[]> {
    return localDB.getOutboxItems();
  }

  /**
   * Enqueues an offline action into the durable IndexedDB outbox
   */
  public async enqueue(
    action: SyncQueueItem['action'],
    payload: any,
    idempotencyKey: string
  ): Promise<SyncQueueItem> {
    const item: SyncQueueItem = {
      id: 'queue-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      idempotencyKey,
      action,
      payload,
      createdAt: Date.now(),
      attempts: 0,
      nextRetryAt: Date.now(),
      status: 'QUEUED'
    };

    await localDB.enqueueOutbox(item);
    this.notify();

    // Trigger process immediately if online
    if (networkManager.isOnline()) {
      this.processQueue();
    }

    return item;
  }

  /**
   * Process all queued outbox items with exponential backoff & jitter
   */
  public async processQueue(): Promise<void> {
    if (this.isSyncing || !networkManager.isOnline()) return;

    this.isSyncing = true;
    this.notify();

    try {
      const allItems = await localDB.getOutboxItems();
      const now = Date.now();
      const readyItems = allItems.filter(
        item => item.status === 'QUEUED' && item.nextRetryAt <= now
      );

      if (readyItems.length === 0) {
        this.isSyncing = false;
        this.notify();
        return;
      }

      // Mark items as in-flight
      for (const item of readyItems) {
        item.status = 'IN_FLIGHT';
        await localDB.updateOutboxItem(item);
      }
      this.notify();

      try {
        const response = await networkManager.fetch('/api/sync/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ queueItems: readyItems })
        });

        if (!response.ok) {
          throw new Error(`Sync HTTP Error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        const results: any[] = data.results || [];

        for (const item of readyItems) {
          const res = results.find(r => r.queueItemId === item.id);
          if (res && res.status === 'SUCCESS') {
            item.status = 'COMPLETED';
            await localDB.updateOutboxItem(item);

            if (item.action === 'ASSIGNMENT_SUBMISSION' && res.result) {
              const updatedSub = {
                ...item.payload,
                status: 'ACCEPTED',
                serverReceiptId: res.result.receiptId,
                version: res.result.version || item.payload.version
              };
              await localDB.saveAssignmentSubmission(updatedSub);
            }
          } else {
            this.handleItemFailure(item, res?.error || 'Unknown sync rejection');
          }
        }
      } catch (networkErr: any) {
        console.warn('Sync attempt failed over network, scheduling backoff:', networkErr.message);
        for (const item of readyItems) {
          this.handleItemFailure(item, networkErr.message);
        }
      }
    } finally {
      this.isSyncing = false;
      this.notify();
    }
  }

  /**
   * Exponential Backoff with Jitter
   * backoff = min(30000, 1000 * 2^attempts) + random(0, 500)
   */
  private async handleItemFailure(item: SyncQueueItem, errorMsg: string) {
    item.attempts += 1;
    item.status = 'QUEUED';
    item.errorMessage = errorMsg;

    const baseBackoff = Math.min(30000, 1000 * Math.pow(2, item.attempts));
    const jitter = Math.floor(Math.random() * 500);
    item.nextRetryAt = Date.now() + baseBackoff + jitter;

    await localDB.updateOutboxItem(item);
  }
}

export const syncEngine = new ClientSyncEngine();
