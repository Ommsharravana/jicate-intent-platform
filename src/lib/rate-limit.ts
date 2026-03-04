// Rate limiting with Upstash Redis (production) or in-memory fallback (development)
//
// Upstash provides distributed rate limiting that works across serverless instances.
// Without it, the in-memory fallback only limits per-instance (ineffective in production).
//
// To enable Upstash (recommended for production):
// 1. Create a free Upstash Redis database at https://upstash.com
// 2. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN env vars
//
// API:
//   checkRateLimit()      - synchronous, always uses in-memory (backward-compatible)
//   checkRateLimitAsync() - async, uses Upstash when configured, falls back to in-memory
//
// MIGRATION: callers should move from checkRateLimit() to checkRateLimitAsync()
// once their call site supports await. See src/middleware.ts line 82.

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

// ── Types & Config ──────────────────────────────────────────────────────────

export interface RateLimitConfig {
  windowMs: number;    // Time window in milliseconds
  maxRequests: number; // Max requests per window
}

export const RATE_LIMITS = {
  ai_endpoint: { windowMs: 60_000, maxRequests: 5 },    // 5/min for AI calls
  auth_endpoint: { windowMs: 60_000, maxRequests: 10 },  // 10/min for auth
  write_endpoint: { windowMs: 60_000, maxRequests: 60 },  // 60/min for API writes
} as const;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

// ── Upstash Implementation ──────────────────────────────────────────────────

// Cache Upstash Ratelimit instances by config key to avoid re-creating on every call
const upstashLimiters = new Map<string, Ratelimit>();

function isUpstashConfigured(): boolean {
  return !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

function getOrCreateUpstashLimiter(config: RateLimitConfig): Ratelimit {
  const configKey = `${config.windowMs}:${config.maxRequests}`;

  const existing = upstashLimiters.get(configKey);
  if (existing) return existing;

  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL!,
    token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  });

  // Convert windowMs to a duration string for Upstash
  // Upstash accepts: "Xs" (seconds), "Xm" (minutes), "Xh" (hours), "Xd" (days), "Xms" (milliseconds)
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.fixedWindow(config.maxRequests, `${config.windowMs} ms`),
    prefix: 'iip_ratelimit',
  });

  upstashLimiters.set(configKey, limiter);
  return limiter;
}

async function checkUpstash(key: string, config: RateLimitConfig): Promise<RateLimitResult> {
  const limiter = getOrCreateUpstashLimiter(config);
  const result = await limiter.limit(key);
  return {
    allowed: result.success,
    remaining: result.remaining,
    resetAt: result.reset,
  };
}

// ── In-Memory Fallback ──────────────────────────────────────────────────────

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const MAX_STORE_SIZE = 10_000; // Evict oldest entries if map grows beyond this
const store = new Map<string, RateLimitEntry>();

// Clean up expired entries every 5 minutes
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (entry.resetAt < now) store.delete(key);
    }
  }, 5 * 60 * 1000);
}

function checkInMemory(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || entry.resetAt < now) {
    // Evict oldest entries if store grows too large (prevents memory leak in long-lived processes)
    if (store.size >= MAX_STORE_SIZE) {
      const firstKey = store.keys().next().value;
      if (firstKey) store.delete(firstKey);
    }
    store.set(key, { count: 1, resetAt: now + config.windowMs });
    return { allowed: true, remaining: config.maxRequests - 1, resetAt: now + config.windowMs };
  }

  entry.count++;
  if (entry.count > config.maxRequests) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  return { allowed: true, remaining: config.maxRequests - entry.count, resetAt: entry.resetAt };
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Synchronous rate limit check using in-memory store.
 *
 * This works in all environments but does NOT share state across serverless
 * instances. For distributed rate limiting, use `checkRateLimitAsync()` instead.
 *
 * Kept for backward compatibility with synchronous callers (e.g., middleware.ts).
 */
export function checkRateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  return checkInMemory(key, config);
}

/**
 * Async rate limit check — uses Upstash Redis when configured, falls back to in-memory.
 *
 * This is the preferred function for production. It provides distributed rate limiting
 * across all serverless instances when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
 * are set.
 *
 * Usage:
 *   const result = await checkRateLimitAsync(key, config);
 *   if (!result.allowed) { return 429; }
 */
export async function checkRateLimitAsync(
  key: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  if (isUpstashConfigured()) {
    try {
      return await checkUpstash(key, config);
    } catch (error) {
      console.warn('Upstash rate limit check failed, falling back to in-memory:', error);
    }
  }

  // Fallback to in-memory
  return checkInMemory(key, config);
}
