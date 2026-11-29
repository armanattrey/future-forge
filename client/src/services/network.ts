/**
 * Production Network Status & Automatic Connectivity Detector
 * Accurately tracks real physical connectivity (browser events + live server heartbeat)
 * Zero simulation - 100% real automated detection.
 */

type NetworkListener = (isOnline: boolean) => void;

const BASE_URL = (import.meta as any).env?.BASE_URL || '/';
const API_BASE_URL = String((import.meta as any).env?.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '');

export class RealNetworkManager {
  private online: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private listeners: Set<NetworkListener> = new Set();
  private pingInterval: any = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleNetworkEvent(true));
      window.addEventListener('offline', () => this.handleNetworkEvent(false));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.checkConnectivity();
        }
      });

      // Verify immediately on load (so static hosting such as GitHub Pages transitions cleanly to Offline Engine)
      this.checkConnectivity();
      // Fixed 5-second interval heartbeat to detect when internet/backend comes back mid-work
      this.pingInterval = setInterval(() => this.checkConnectivity(), 5000);
    }
  }

  public isOnline(): boolean {
    return this.online;
  }

  public resolveApiUrl(url: string): string {
    if (!url.startsWith('/api/')) return url;
    if (API_BASE_URL) {
      return `${API_BASE_URL}${url}`;
    }
    return `${BASE_URL}${url.slice(1)}`;
  }

  public getWebSocketUrl(): string {
    if (API_BASE_URL) {
      const wsBase = API_BASE_URL.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
      return `${wsBase}/ws`;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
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

      const healthUrl = this.resolveApiUrl('/api/health');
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
    return window.fetch(this.resolveApiUrl(url), options);
  }
}

export const networkManager = new RealNetworkManager();
