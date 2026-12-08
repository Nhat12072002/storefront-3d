import "server-only";

import { headers } from "next/headers";

/**
 * In-memory sliding-window rate limiter.
 *
 * Each key keeps the timestamps of its accepted calls inside the window. A call is accepted while fewer than
 * `limit` of them are younger than `windowMs`; rejected calls are not recorded, so a blocked caller is let
 * back in as soon as the oldest accepted call leaves the window.
 *
 * Scope: the counters live in this Node.js process. They reset on restart and are not shared between
 * instances, so with N instances behind a load balancer the effective limit is up to N times higher. For a
 * multi-instance or serverless deployment keep these two function signatures and back them with a shared
 * store instead, for example Redis (a sorted set per key, trimmed and counted in one Lua script or MULTI)
 * or a hosted limiter such as Upstash Ratelimit.
 *
 * Memory is bounded: a key stores at most `limit` timestamps, expired keys are swept once a minute, and when
 * more than MAX_TRACKED_KEYS keys are alive the least recently used ones are dropped. Dropping a live key
 * forgets its count, which errs on the side of letting a caller through under extreme key churn.
 */

const MAX_TRACKED_KEYS = 10_000;
const MAX_KEY_LENGTH = 200;
const SWEEP_INTERVAL_MS = 60_000;

/** Longest textual form of an IP address (an IPv4-mapped IPv6 address). */
const MAX_IP_LENGTH = 45;
const UNKNOWN_CLIENT_IP = "unknown";

interface Bucket {
  /** Timestamps (ms) of the accepted calls still inside the window, oldest first. */
  hits: number[];
  /** When the newest hit leaves the window and the bucket can be forgotten. */
  expiresAt: number;
}

interface RateLimitStore {
  /** Insertion order doubles as recency order: a bucket is re-inserted every time it is used. */
  buckets: Map<string, Bucket>;
  nextSweepAt: number;
}

// Next.js can load this module more than once in a process (separate server bundles, hot reload in
// development). Pinning the store to globalThis keeps one set of counters per process.
const globalForRateLimit = globalThis as unknown as { sottoRateLimitStore?: RateLimitStore };

function getStore(): RateLimitStore {
  globalForRateLimit.sottoRateLimitStore ??= { buckets: new Map(), nextSweepAt: 0 };
  return globalForRateLimit.sottoRateLimitStore;
}

function sweepExpired(store: RateLimitStore, now: number): void {
  for (const [key, bucket] of store.buckets) {
    if (bucket.expiresAt <= now) store.buckets.delete(key);
  }
  store.nextSweepAt = now + SWEEP_INTERVAL_MS;
}

function evictOverflow(store: RateLimitStore, now: number): void {
  if (store.buckets.size <= MAX_TRACKED_KEYS) return;
  sweepExpired(store, now);
  for (const key of store.buckets.keys()) {
    if (store.buckets.size <= MAX_TRACKED_KEYS) return;
    store.buckets.delete(key);
  }
}

/**
 * Record one attempt for `key` and report whether it is allowed.
 * `retryAfterMs` is 0 when allowed, otherwise the time until the next attempt can succeed.
 * Callers build keys such as "sign-in:ip:203.0.113.7"; never put secrets in a key.
 */
export function rateLimit(
  key: string,
  options: { limit: number; windowMs: number },
): { ok: boolean; retryAfterMs: number } {
  const { limit, windowMs } = options;
  if (limit < 1) return { ok: false, retryAfterMs: windowMs };

  const now = Date.now();
  const store = getStore();
  if (now >= store.nextSweepAt) sweepExpired(store, now);

  const boundedKey = key.length > MAX_KEY_LENGTH ? key.slice(0, MAX_KEY_LENGTH) : key;
  const windowStart = now - windowMs;
  const hits = (store.buckets.get(boundedKey)?.hits ?? []).filter((timestamp) => timestamp > windowStart);
  const isAllowed = hits.length < limit;
  if (isAllowed) hits.push(now);

  // Delete before set so the bucket moves to the most recently used end of the map.
  store.buckets.delete(boundedKey);
  store.buckets.set(boundedKey, { hits, expiresAt: hits[hits.length - 1] + windowMs });

  if (isAllowed) {
    evictOverflow(store, now);
    return { ok: true, retryAfterMs: 0 };
  }
  // Blocked until enough of the oldest hits have left the window to free one slot.
  return { ok: false, retryAfterMs: hits[hits.length - limit] + windowMs - now };
}

/**
 * Best-effort client address for rate-limit keys: the first entry of `X-Forwarded-For`, then `X-Real-IP`,
 * then "unknown". Both headers are only trustworthy behind a reverse proxy that overwrites them; when the
 * app is exposed directly a client can send its own value and dodge per-IP limits, which is why sign-in is
 * also limited per email address.
 */
export async function getClientIp(): Promise<string> {
  const requestHeaders = await headers();
  const forwardedFor = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = forwardedFor || requestHeaders.get("x-real-ip")?.trim();
  if (!candidate) return UNKNOWN_CLIENT_IP;
  return candidate.slice(0, MAX_IP_LENGTH).toLowerCase();
}
