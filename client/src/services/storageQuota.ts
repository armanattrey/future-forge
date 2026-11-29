/**
 * Storage Quota Manager
 * Uses navigator.storage API to report IndexedDB usage and estimated quota.
 * Provides real-time storage health for the offline-first platform.
 */

export interface StorageReport {
  usedBytes: number;
  quotaBytes: number;
  usagePercent: number;
  isPersisted: boolean;
  usedFormatted: string;
  quotaFormatted: string;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export async function getStorageReport(): Promise<StorageReport> {
  const fallback: StorageReport = {
    usedBytes: 0,
    quotaBytes: 0,
    usagePercent: 0,
    isPersisted: false,
    usedFormatted: '—',
    quotaFormatted: '—',
  };

  if (!navigator.storage || !navigator.storage.estimate) {
    return fallback;
  }

  try {
    const estimate = await navigator.storage.estimate();
    const usedBytes = estimate.usage ?? 0;
    const quotaBytes = estimate.quota ?? 0;
    const usagePercent = quotaBytes > 0 ? (usedBytes / quotaBytes) * 100 : 0;

    let isPersisted = false;
    if (navigator.storage.persisted) {
      isPersisted = await navigator.storage.persisted();
    }

    return {
      usedBytes,
      quotaBytes,
      usagePercent,
      isPersisted,
      usedFormatted: formatBytes(usedBytes),
      quotaFormatted: formatBytes(quotaBytes),
    };
  } catch {
    return fallback;
  }
}

export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage || !navigator.storage.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
