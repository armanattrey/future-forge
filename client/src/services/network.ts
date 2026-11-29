/**
 * Production Network Status & Automatic Connectivity Detector
 * Accurately tracks real physical connectivity (browser events + live server heartbeat)
 * Zero simulation - 100% real automated detection.
 */

export type ConnectionState = 'ONLINE' | 'WAKING' | 'OFFLINE';
type NetworkListener = (isOnline: boolean) => void;
type StateListener = (state: ConnectionState) => void;

const BASE_URL = (import.meta as any).env?.BASE_URL || '/';
const API_BASE_URL = String((import.meta as any).env?.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '');

export class RealNetworkManager {
  private online: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private state: ConnectionState =
    typeof navigator !== 'undefined' && !navigator.onLine
      ? 'OFFLINE'
      : API_BASE_URL
      ? 'WAKING'
      : 'ONLINE';
  private listeners: Set<NetworkListener> = new Set();
  private stateListeners: Set<StateListener> = new Set();
  private pingInterval: any = null;
  private firstOnlineAt: number = Date.now();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleNetworkEvent(true));
      window.addEventListener('offline', () => this.handleNetworkEvent(false));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.checkConnectivity();
        }
      });

      // Verify immediately on load (wakes remote Render backend if sleeping)
      this.checkConnectivity();
      // Fixed 5-second interval heartbeat to detect when internet/backend comes back mid-work
      this.pingInterval = setInterval(() => this.checkConnectivity(), 5000);
    }
  }

  public isOnline(): boolean {
    return this.online;
  }

  public getState(): ConnectionState {
    return this.state;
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

  public subscribeState(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => this.stateListeners.delete(listener);
  }

  private setStatus(nextOnline: boolean, nextState: ConnectionState) {
    const onlineChanged = this.online !== nextOnline;
    const stateChanged = this.state !== nextState;
    this.online = nextOnline;
    this.state = nextState;
    if (onlineChanged) {
      this.listeners.forEach(fn => fn(this.online));
    }
    if (stateChanged) {
      this.stateListeners.forEach(fn => fn(this.state));
    }
  }

  private handleNetworkEvent(status: boolean) {
    if (!status) {
      this.setStatus(false, 'OFFLINE');
      return;
    }
    this.firstOnlineAt = Date.now();
    if (API_BASE_URL && !this.online) {
      this.setStatus(false, 'WAKING');
    }
    this.checkConnectivity();
  }

  private async checkConnectivity() {
    if (!navigator.onLine) {
      this.setStatus(false, 'OFFLINE');
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutMs = API_BASE_URL ? 4500 : 2500;
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const healthUrl = this.resolveApiUrl('/api/health');
      const res = await fetch(healthUrl, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      const contentType = res.headers.get('content-type') || '';
      const reachable = res.ok && contentType.includes('application/json');
      if (reachable) {
        this.setStatus(true, 'ONLINE');
      } else if (API_BASE_URL && Date.now() - this.firstOnlineAt < 65000 && res.status >= 500) {
        this.setStatus(false, 'WAKING');
      } else {
        this.setStatus(false, 'OFFLINE');
      }
    } catch {
      const withinColdStartWindow = API_BASE_URL && navigator.onLine && Date.now() - this.firstOnlineAt < 65000;
      this.setStatus(false, withinColdStartWindow ? 'WAKING' : 'OFFLINE');
    }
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
