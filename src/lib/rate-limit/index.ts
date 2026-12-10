import "server-only";

import { headers } from "next/headers";

import { db } from "@/lib/db";

import { createDatabaseRateLimitStore } from "./database-store";
import { createMemoryRateLimitStore } from "./memory-store";
import type { RateLimitOptions, RateLimitResult, RateLimitStore } from "./sliding-window";

export type { RateLimitOptions, RateLimitResult } from "./sliding-window";

/**
 * Sliding-window rate limiter shared by every server instance.
 *
 * Semantics: each key keeps the timestamps of its accepted calls inside the window. A call is accepted while
 * fewer than `limit` of them are younger than `windowMs`; refused calls are not recorded, so a blocked caller
 * is let back in as soon as the oldest accepted call leaves the window (`retryAfterMs` says when).
 *
 * Store, chosen by RATE_LIMIT_STORE:
 * - "database" (default): one RateLimitBucket row per key in the app's own database, so the counts are
 *   shared by every instance and survive restarts, with no extra service to run and secure.
 * - "memory": counts kept in this process (./memory-store.ts). They reset on restart and are not shared,
 *   so only for a single instance that should not write to the database on every attempt.
 *
 * Why one row per key, written with compare-and-set:
 * - It is atomic with portable Prisma operations only. `updateMany({ where: { key, version } })` runs as one
 *   `UPDATE ... WHERE key = ? AND version = ?` on SQLite and PostgreSQL alike, and its row count tells the
 *   caller whether its write won. A loser reads again and decides again, so no hit is lost and no more than
 *   `limit` calls are accepted per window, at any isolation level. The first call for a key creates the row;
 *   a unique-constraint conflict means another call created it first, and the loop reads again.
 * - Every lost round means another call was accepted meanwhile, so the loop always makes progress. It stops
 *   after a few rounds and refuses the call for a second: only a burst of that many simultaneous accepted
 *   calls on one key gets there, and refusing more is the safe direction.
 * - A refused call only reads. An accepted call reads once and writes once. A row holds at most `limit`
 *   timestamps.
 * - Rejected alternatives: a row per hit needs count-then-insert, which over-admits under concurrency unless
 *   the transaction is SERIALIZABLE or locks rows, and both differ per database. A fixed-window counter
 *   (`upsert` with `increment`) is atomic but admits up to twice the limit around a window edge and counts
 *   refused calls. Redis or a hosted limiter would be one more service to run.
 * - Cleanup: a row's `expiresAt` is its newest hit plus the window. Each process deletes expired rows in
 *   batches, once a minute and again on the next call whenever a batch came back full, so the table holds
 *   about the keys used within the longest window (one hour), however fast new keys arrive. Keys contain
 *   client addresses and email addresses, which are therefore kept about that long and no longer.
 * - Clocks: hits carry the instance's clock. Keep instance clocks in sync (NTP): skew moves the window
 *   edges by the skew, never the count.
 *
 * When the store fails (database down, table missing), the caller decides with `failOpen`:
 * - Default, fail closed: the error propagates, so the attempt fails like any other database error and is
 *   never let through unlimited. For the guessing limits: sign-in, sign-up, password reset and change, and
 *   order tracking. Those flows need the database next anyway, so failing closed costs no availability.
 * - `failOpen: true`: the error is logged and the call goes ahead. For the volume limits (order placement,
 *   the contact and newsletter forms), so a fault in the limiter alone does not stop sales or messages.
 */

const MAX_KEY_LENGTH = 200;

type StoreKind = "database" | "memory";

// Next.js can load this module more than once in a process (separate server bundles, hot reload in
// development). Pinning the stores to globalThis keeps one memory store and one sweep clock per process.
type StoresByKind = Partial<Record<StoreKind, RateLimitStore>>;
const globalForRateLimit = globalThis as unknown as { sottoRateLimitStores?: StoresByKind };

function readStoreKind(value: string | undefined): StoreKind {
  const kind = value?.trim() || "database";
  if (kind === "database" || kind === "memory") return kind;
  throw new Error(`RATE_LIMIT_STORE must be "database" or "memory", not "${kind}".`);
}

function getStore(): RateLimitStore {
  const kind = readStoreKind(process.env.RATE_LIMIT_STORE);
  const stores = (globalForRateLimit.sottoRateLimitStores ??= {});
  stores[kind] ??= kind === "memory" ? createMemoryRateLimitStore() : createDatabaseRateLimitStore(db);
  return stores[kind];
}

export interface RateLimitCall extends RateLimitOptions {
  /** Let the call through when the store fails, instead of throwing. Volume limits only; see above. */
  failOpen?: boolean;
}

/**
 * Record one attempt for `key` and report whether it is allowed.
 * `retryAfterMs` is 0 when allowed, otherwise the time until the next attempt can succeed.
 * Callers build keys such as "sign-in:ip:203.0.113.7"; never put secrets in a key.
 */
export async function rateLimit(key: string, options: RateLimitCall): Promise<RateLimitResult> {
  const { limit, windowMs, failOpen = false } = options;
  if (limit < 1) return { ok: false, retryAfterMs: windowMs };

  const store = getStore();
  const boundedKey = key.length > MAX_KEY_LENGTH ? key.slice(0, MAX_KEY_LENGTH) : key;
  try {
    return await store.hit(boundedKey, { limit, windowMs }, Date.now());
  } catch (error) {
    if (!failOpen) throw error;
    // Name the scope only: the rest of the key is a client address or an email address.
    const scope = key.split(":", 1)[0];
    console.error(`Rate limit store failed for "${scope}"; letting the call through.`, error);
    return { ok: true, retryAfterMs: 0 };
  }
}

/** Longest textual form of an IP address (an IPv4-mapped IPv6 address). */
const MAX_IP_LENGTH = 45;
const UNKNOWN_CLIENT_IP = "unknown";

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
