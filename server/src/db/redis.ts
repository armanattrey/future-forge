import Redis from 'ioredis';

export class RedisService {
  private client: Redis | null = null;
  private subscriber: Redis | null = null;
  private connected: boolean = false;
  private connectionError: string | null = null;

  // In-memory fallback if Redis is not running locally
  private memoryIdempotency = new Set<string>();
  private memoryCache = new Map<string, { value: string; expiresAt: number }>();

  constructor() {
    const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

    try {
      this.client = new Redis(redisUrl, {
        lazyConnect: true,
        connectTimeout: 2000,
        maxRetriesPerRequest: 1,
        retryStrategy: () => null // Don't hang indefinitely on connection refusal
      });

      this.client.on('error', (err) => {
        this.connected = false;
        this.connectionError = err.message;
      });
    } catch (err: any) {
      this.connectionError = err.message;
    }
  }

  async init(): Promise<boolean> {
    if (!this.client) return false;

    try {
      await this.client.connect();
      const pong = await this.client.ping();
      this.connected = pong === 'PONG';
      console.log('[Redis] Connected successfully to Redis server (PONG)');
      return true;
    } catch (err: any) {
      this.connected = false;
      this.connectionError = err.message;
      console.log(`[Redis] Standalone/Offline mode: Redis not detected on host (${err.message}). Using in-memory idempotency cache.`);
      return false;
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  getStatus(): { connected: boolean; error: string | null } {
    return { connected: this.connected, error: this.connectionError };
  }

  /**
   * Atomic idempotency guard: returns true if key is NEW and acquired; false if duplicate
   */
  async checkAndSetIdempotency(key: string, value: string, ttlSeconds = 86400): Promise<boolean> {
    if (this.connected && this.client) {
      try {
        const res = await this.client.set(`idempotency:${key}`, value, 'EX', ttlSeconds, 'NX');
        return res === 'OK';
      } catch (err: any) {
        console.error('[Redis] Error checking idempotency:', err.message);
      }
    }

    // High-performance local in-memory fallback
    if (this.memoryIdempotency.has(key)) {
      return false; // Duplicate rejected!
    }
    this.memoryIdempotency.add(key);
    return true;
  }

  async cacheSet(key: string, value: string, ttlSeconds = 3600): Promise<void> {
    if (this.connected && this.client) {
      try {
        await this.client.set(key, value, 'EX', ttlSeconds);
        return;
      } catch (err: any) {
        console.error('[Redis] Cache set error:', err.message);
      }
    }
    this.memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async cacheGet(key: string): Promise<string | null> {
    if (this.connected && this.client) {
      try {
        return await this.client.get(key);
      } catch (err: any) {
        console.error('[Redis] Cache get error:', err.message);
      }
    }
    const item = this.memoryCache.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.memoryCache.delete(key);
      return null;
    }
    return item.value;
  }
}

export const redisService = new RedisService();
