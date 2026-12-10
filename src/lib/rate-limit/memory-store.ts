import { slideWindow, type RateLimitStore } from "./sliding-window";

const DEFAULT_MAX_TRACKED_KEYS = 10_000;
const SWEEP_INTERVAL_MS = 60_000;

interface Bucket {
  /** Timestamps (ms) of the accepted calls still inside the window, oldest first. */
  hits: number[];
  /** When the newest hit leaves the window and the bucket can be forgotten. */
  expiresAt: number;
}

/**
 * Hits kept in this Node.js process: they reset on restart and are not shared between instances. Used
 * with RATE_LIMIT_STORE=memory (one instance, no database writes) and by the unit tests.
 *
 * Memory is bounded: a key stores at most `limit` timestamps, expired keys are swept once a minute, and
 * when more than `maxKeys` keys are alive the least recently used ones are dropped. Dropping a live key
 * forgets its count, which errs on the side of letting a caller through under extreme key churn.
 */
export function createMemoryRateLimitStore(maxKeys: number = DEFAULT_MAX_TRACKED_KEYS): RateLimitStore {
  // Insertion order doubles as recency order: a bucket is re-inserted every time it is used.
  const buckets = new Map<string, Bucket>();
  let nextSweepAt = 0;

  function sweepExpired(now: number): void {
    for (const [key, bucket] of buckets) {
      if (bucket.expiresAt <= now) buckets.delete(key);
    }
    nextSweepAt = now + SWEEP_INTERVAL_MS;
  }

  function evictOverflow(now: number): void {
    if (buckets.size <= maxKeys) return;
    sweepExpired(now);
    for (const key of buckets.keys()) {
      if (buckets.size <= maxKeys) return;
      buckets.delete(key);
    }
  }

  return {
    async hit(key, options, now) {
      if (now >= nextSweepAt) sweepExpired(now);
      const bucket = buckets.get(key);
      const decision = slideWindow(bucket?.hits ?? [], now, options);
      if (!decision.ok) {
        // Refused calls are not recorded; only refresh the bucket's place in the recency order.
        if (bucket) {
          buckets.delete(key);
          buckets.set(key, bucket);
        }
        return { ok: false, retryAfterMs: decision.retryAfterMs };
      }
      // Delete before set so the bucket moves to the most recently used end of the map.
      buckets.delete(key);
      buckets.set(key, { hits: decision.hits, expiresAt: decision.expiresAt });
      evictOverflow(now);
      return { ok: true, retryAfterMs: 0 };
    },
  };
}
