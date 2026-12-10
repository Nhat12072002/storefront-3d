import { Prisma, type PrismaClient } from "@/generated/prisma/client";

import { slideWindow, type RateLimitStore } from "./sliding-window";

/** The part of the Prisma client the store needs, so tests can hand in their own client. */
export type RateLimitDatabase = Pick<PrismaClient, "rateLimitBucket">;

export interface DatabaseRateLimitStore extends RateLimitStore {
  /** Delete up to one batch of expired rows; returns how many were deleted. */
  sweep(now: number): Promise<number>;
}

/** Each lost write means another call was accepted meanwhile, so this many rounds covers any real burst. */
const MAX_ATTEMPTS = 10;
/** Wait suggested to a call that lost every round: the key is under a burst of simultaneous calls. */
const CONTENTION_RETRY_MS = 1_000;
const SWEEP_INTERVAL_MS = 60_000;
const SWEEP_BATCH_SIZE = 500;
const UNIQUE_CONSTRAINT_VIOLATION = "P2002";

function isUniqueConstraintViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_CONSTRAINT_VIOLATION;
}

/** The stored hits, or none when the column holds anything but a list of timestamps. */
function readHits(value: Prisma.JsonValue): number[] {
  if (!Array.isArray(value)) return [];
  return value.filter((hit): hit is number => typeof hit === "number" && Number.isFinite(hit));
}

/**
 * Hits kept in the RateLimitBucket table, one row per key, shared by every instance that uses the same
 * database. Why this shape and how it stays correct under concurrency: see ./index.ts.
 */
export function createDatabaseRateLimitStore(
  database: RateLimitDatabase,
  sweepIntervalMs: number = SWEEP_INTERVAL_MS,
): DatabaseRateLimitStore {
  const buckets = database.rateLimitBucket;
  let nextSweepAt = 0;

  async function sweep(now: number): Promise<number> {
    nextSweepAt = now + sweepIntervalMs;
    const expired = { expiresAt: { lte: new Date(now) } };
    const batch = await buckets.findMany({ where: expired, select: { key: true }, take: SWEEP_BATCH_SIZE });
    if (batch.length === 0) return 0;
    // The delete repeats the expiry test on each row, because a hit may have renewed a row since the batch
    // was read: PostgreSQL re-checks a row's own columns when the delete had to wait for that hit, so a
    // renewed row stays. (`deleteMany({ limit })` cannot: it deletes by a key list it read beforehand.)
    const { count } = await buckets.deleteMany({ where: { key: { in: batch.map((row) => row.key) }, ...expired } });
    // A full batch means more expired rows are waiting: the next call sweeps again, so cleanup keeps up
    // with any rate of new keys while no single call deletes more than one batch.
    if (batch.length >= SWEEP_BATCH_SIZE) nextSweepAt = now;
    return count;
  }

  /** True when this call created the key's row, false when another call created it first. */
  async function createBucket(key: string, data: { hits: number[]; expiresAt: Date }): Promise<boolean> {
    try {
      await buckets.create({ data: { key, ...data } });
      return true;
    } catch (error) {
      if (isUniqueConstraintViolation(error)) return false;
      throw error;
    }
  }

  return {
    sweep,
    async hit(key, options, now) {
      if (now >= nextSweepAt) {
        // Housekeeping only: a failed sweep must not decide the call, and the next one retries it.
        await sweep(now).catch((error: unknown) => console.error("Rate limit sweep failed.", error));
      }
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
        const row = await buckets.findUnique({ where: { key } });
        const decision = slideWindow(row ? readHits(row.hits) : [], now, options);
        // A refused call writes nothing, so the read alone decides it.
        if (!decision.ok) return { ok: false, retryAfterMs: decision.retryAfterMs };

        const data = { hits: decision.hits, expiresAt: new Date(decision.expiresAt) };
        if (!row) {
          if (await createBucket(key, data)) return { ok: true, retryAfterMs: 0 };
          continue;
        }
        // Compare-and-set: this writes only if no other call wrote the row since it was read.
        const { count } = await buckets.updateMany({
          where: { key, version: row.version },
          data: { ...data, version: { increment: 1 } },
        });
        if (count === 1) return { ok: true, retryAfterMs: 0 };
      }
      return { ok: false, retryAfterMs: CONTENTION_RETRY_MS };
    },
  };
}
