/**
 * The sliding-window log both rate-limit stores apply (see ./index.ts). Pure, so the stores differ only in
 * where they keep the hits and how they write them back.
 */

export interface RateLimitOptions {
  /** Calls accepted per window. Below 1, every call is refused. */
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  ok: boolean;
  /** 0 when allowed, otherwise the time until the next call can succeed. */
  retryAfterMs: number;
}

/** Where a rate limiter keeps its hits. `now` is passed in so the window can be tested without timers. */
export interface RateLimitStore {
  /** Count one call for `key` at `now` (epoch ms) and report whether it is accepted. */
  hit(key: string, options: RateLimitOptions, now: number): Promise<RateLimitResult>;
}

export type WindowDecision =
  | {
      ok: true;
      /** The hits to store: the ones still inside the window plus this call, oldest first. */
      hits: number[];
      /** When the newest hit leaves the window and the key can be forgotten (epoch ms). */
      expiresAt: number;
    }
  | { ok: false; retryAfterMs: number };

/**
 * Decide one call made at `now` against the hits stored for its key. A call is accepted while fewer than
 * `limit` hits are younger than `windowMs`. A refused call is not recorded, so a blocked caller is let back
 * in as soon as the oldest hit leaves the window, and there is nothing to write back.
 *
 * Only the newest `limit` hits are kept: they alone decide both the verdict and the wait. Hits are sorted
 * first because instances with slightly different clocks can write them out of order.
 */
export function slideWindow(storedHits: readonly number[], now: number, options: RateLimitOptions): WindowDecision {
  const { limit, windowMs } = options;
  if (limit < 1) return { ok: false, retryAfterMs: windowMs };

  const windowStart = now - windowMs;
  const live = storedHits.filter((timestamp) => timestamp > windowStart).sort((a, b) => a - b);
  if (live.length < limit) {
    const hits = [...live, now].sort((a, b) => a - b).slice(-limit);
    return { ok: true, hits, expiresAt: hits[hits.length - 1] + windowMs };
  }
  // Blocked until enough of the oldest hits have left the window to free one slot. A hit stamped ahead of
  // this instance's clock could push that past one window; never promise a longer wait than the window.
  const retryAfterMs = live[live.length - limit] + windowMs - now;
  return { ok: false, retryAfterMs: Math.min(retryAfterMs, windowMs) };
}
