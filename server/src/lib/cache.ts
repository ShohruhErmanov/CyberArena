import { Redis } from 'ioredis';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config.js';

// Redis when available, in-memory fallback otherwise (single-instance dev/test).
let redis: Redis | null = null;
if (config.redisUrl && !config.isTest) {
  redis = new Redis(config.redisUrl, { lazyConnect: false, maxRetriesPerRequest: 1, enableOfflineQueue: false });
  redis.on('error', () => {});
}
const mem = new Map<string, { v: string; exp: number }>();

function redisReady() {
  return redis?.status === 'ready';
}

export async function cacheGet(key: string): Promise<string | null> {
  if (redisReady()) return redis!.get(key);
  const e = mem.get(key);
  if (!e || e.exp < Date.now()) return null;
  return e.v;
}

export async function cacheSet(key: string, value: string, ttlSec: number) {
  if (redisReady()) await redis!.set(key, value, 'EX', ttlSec);
  else mem.set(key, { v: value, exp: Date.now() + ttlSec * 1000 });
}

export async function cacheDelPrefix(prefix: string) {
  if (redisReady()) {
    const keys = await redis!.keys(`${prefix}*`);
    if (keys.length) await redis!.del(...keys);
  }
  for (const k of mem.keys()) if (k.startsWith(prefix)) mem.delete(k);
}

async function incr(key: string, windowSec: number): Promise<number> {
  if (redisReady()) {
    const n = await redis!.incr(key);
    if (n === 1) await redis!.expire(key, windowSec);
    return n;
  }
  const e = mem.get(key);
  if (!e || e.exp < Date.now()) {
    mem.set(key, { v: '1', exp: Date.now() + windowSec * 1000 });
    return 1;
  }
  e.v = String(Number(e.v) + 1);
  return Number(e.v);
}

export function rateLimit(name: string, max: number, windowSec: number, keyFn?: (req: Request) => string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (config.isTest && !process.env.TEST_RATE_LIMIT) return next();
    const key = `rl:${name}:${keyFn ? keyFn(req) : req.user?.id ?? req.ip}`;
    const n = await incr(key, windowSec);
    if (n > max) return res.status(429).json({ error: "So'rovlar juda ko'p, biroz kuting" });
    next();
  };
}
