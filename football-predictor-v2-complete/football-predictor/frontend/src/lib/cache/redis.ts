// ============================================================
// CACHING LAYER
// Redis primary, in-memory fallback
// ============================================================

import { Redis } from 'ioredis';

// ─── CACHE CLIENT ────────────────────────────────────────────

let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (!process.env.REDIS_URL) return null;
  if (!redis) {
    try {
      redis = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 3,
        enableOfflineQueue: false,
        lazyConnect: true,
      });
      redis.on('error', (err) => {
        console.warn('Redis error (falling back to memory):', err.message);
        redis = null;
      });
    } catch {
      redis = null;
    }
  }
  return redis;
}

// ─── IN-MEMORY FALLBACK ──────────────────────────────────────

const memoryCache = new Map<string, { value: unknown; expiresAt: number }>();

function memGet<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function memSet(key: string, value: unknown, ttlSeconds: number): void {
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

function memDel(key: string): void {
  memoryCache.delete(key);
}

// ─── UNIFIED CACHE API ───────────────────────────────────────

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    const r = getRedis();
    if (r) {
      try {
        const val = await r.get(key);
        return val ? (JSON.parse(val) as T) : null;
      } catch {
        return memGet<T>(key);
      }
    }
    return memGet<T>(key);
  },

  async set(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
    const r = getRedis();
    if (r) {
      try {
        await r.set(key, JSON.stringify(value), 'EX', ttlSeconds);
        return;
      } catch {
        /* fall through */
      }
    }
    memSet(key, value, ttlSeconds);
  },

  async del(key: string): Promise<void> {
    const r = getRedis();
    if (r) {
      try {
        await r.del(key);
        return;
      } catch {
        /* fall through */
      }
    }
    memDel(key);
  },

  async invalidatePattern(pattern: string): Promise<void> {
    const r = getRedis();
    if (r) {
      try {
        const keys = await r.keys(pattern);
        if (keys.length) await r.del(...keys);
        return;
      } catch {
        /* fall through */
      }
    }
    // Clear matching keys from memory cache
    for (const key of memoryCache.keys()) {
      if (key.startsWith(pattern.replace('*', ''))) {
        memoryCache.delete(key);
      }
    }
  },

  async getOrSet<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlSeconds = 300
  ): Promise<T> {
    const cached = await cache.get<T>(key);
    if (cached !== null) return cached;
    const value = await fetcher();
    await cache.set(key, value, ttlSeconds);
    return value;
  },
};

// ─── CACHE KEY BUILDERS ──────────────────────────────────────

export const CacheKeys = {
  fixtures: (date: string) => `fixtures:${date}`,
  fixture: (id: string) => `fixture:${id}`,
  liveFixtures: () => 'fixtures:live',
  prediction: (fixtureId: string) => `prediction:${fixtureId}`,
  standings: (leagueId: number, season: number) => `standings:${leagueId}:${season}`,
  h2h: (t1: number, t2: number) => `h2h:${Math.min(t1, t2)}-${Math.max(t1, t2)}`,
  teamStats: (teamId: number, leagueId: number) => `team:${teamId}:stats:${leagueId}`,
  odds: (fixtureId: string) => `odds:${fixtureId}`,
  accumulator: (id: string) => `accum:${id}`,
};

// ─── TTL CONSTANTS (seconds) ─────────────────────────────────

export const TTL = {
  LIVE_FIXTURES: 30,         // 30s for live match data
  FIXTURES: 300,             // 5min for upcoming fixtures
  ODDS: 60,                  // 1min for odds
  STANDINGS: 3600,           // 1hr for standings
  PREDICTIONS: 1800,         // 30min for predictions
  H2H: 86400,                // 24hr for head-to-head
  TEAM_STATS: 3600,          // 1hr for team stats
};
