/**
 * Production Network Status & Automatic Connectivity Detector
 * Accurately tracks real physical connectivity (browser events + live server heartbeat)
 * Zero simulation - 100% real automated detection.
 */

type NetworkListener = (isOnline: boolean) => void;

const BASE_URL = (import.meta as any).env?.BASE_URL || '/';

export class RealNetworkManager {
  private online: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private listeners: Set<NetworkListener> = new Set();
  private pingInterval: any = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleNetworkEvent(true));
      window.addEventListener('offline', () => this.handleNetworkEvent(false));

      // Verify immediately on load (so static hosting such as GitHub Pages transitions cleanly to Offline Engine)
      this.checkConnectivity();
      // Periodic non-blocking background heartbeat to verify true cloud connectivity
      this.pingInterval = setInterval(() => this.checkConnectivity(), 5000);
    }
  }

  public isOnline(): boolean {
    return this.online;
  }

  public subscribe(listener: NetworkListener): () => void {
    this.listeners.add(listener);
    listener(this.online);
    return () => this.listeners.delete(listener);
  }

  private handleNetworkEvent(status: boolean) {
    if (this.online !== status) {
      this.online = status;
      this.notify();
    }
    if (status) {
      this.checkConnectivity();
    }
  }

  private async checkConnectivity() {
    if (!navigator.onLine) {
      if (this.online) {
        this.online = false;
        this.notify();
      }
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const healthUrl = `${BASE_URL}api/health`;
      const res = await fetch(healthUrl, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      const contentType = res.headers.get('content-type') || '';
      const reachable = res.ok && contentType.includes('application/json');
      if (this.online !== reachable) {
        this.online = reachable;
        this.notify();
      }
    } catch {
      if (this.online) {
        this.online = false;
        this.notify();
      }
    }
  }

  private notify() {
    this.listeners.forEach(fn => fn(this.online));
  }

  /**
   * Resilient production fetch wrapper
   */
  public async fetch(url: string, options?: RequestInit): Promise<Response> {
    if (!this.online && !url.endsWith('/api/health')) {
      throw new Error('ERR_NETWORK_DISCONNECTED: Operating in offline mode.');
    }
    const resolved = url.startsWith('/api/') ? `${BASE_URL}${url.slice(1)}` : url;
    return window.fetch(resolved, options);
  }
}

export const networkManager = new RealNetworkManager();
