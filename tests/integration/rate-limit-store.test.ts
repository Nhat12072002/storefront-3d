import { randomUUID } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { createDriverAdapter } from "@/lib/db-adapter";
import { createDatabaseRateLimitStore, type RateLimitDatabase } from "@/lib/rate-limit/database-store";
import { createMemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import type { RateLimitStore } from "@/lib/rate-limit/sliding-window";

import { hasSeededDatabase } from "../setup/test-db";

/** A key no other test uses, so tests never share a row. */
function freshKey(scope: string): string {
  return `test-${scope}:${randomUUID()}`;
}

/** Wraps the client to count the writes that lost a race, proving the concurrent path was exercised. */
function countingDatabase(database: RateLimitDatabase): { database: RateLimitDatabase; lostWrites: () => number } {
  let lost = 0;
  const buckets = database.rateLimitBucket;
  const wrapped = {
    findUnique: buckets.findUnique.bind(buckets),
    findMany: buckets.findMany.bind(buckets),
    deleteMany: buckets.deleteMany.bind(buckets),
    create: async (args: Parameters<typeof buckets.create>[0]) => {
      try {
        return await buckets.create(args);
      } catch (error) {
        lost += 1;
        throw error;
      }
    },
    updateMany: async (args: Parameters<typeof buckets.updateMany>[0]) => {
      const result = await buckets.updateMany(args);
      if (result.count === 0) lost += 1;
      return result;
    },
  };
  return { database: { rateLimitBucket: wrapped } as unknown as RateLimitDatabase, lostWrites: () => lost };
}

const stores: Array<[string, () => RateLimitStore]> = [
  ["memory", () => createMemoryRateLimitStore()],
  ["database", () => createDatabaseRateLimitStore(db)],
];

describe.skipIf(!hasSeededDatabase)("rate-limit stores", () => {
  describe.each(stores)("%s store", (_name, createStore) => {
    const options = { limit: 3, windowMs: 1_000 };

    it("accepts the limit, refuses the rest with the wait, and does not record refusals", async () => {
      const store = createStore();
      const key = freshKey("semantics");
      const t0 = Date.now();
      const outcomes = [];
      for (const offset of [0, 100, 200, 300, 400]) outcomes.push(await store.hit(key, options, t0 + offset));
      expect(outcomes).toEqual([
        { ok: true, retryAfterMs: 0 },
        { ok: true, retryAfterMs: 0 },
        { ok: true, retryAfterMs: 0 },
        { ok: false, retryAfterMs: 700 },
        { ok: false, retryAfterMs: 600 },
      ]);
      // The window slides: the first hit leaves, one slot opens, the refusals never counted.
      expect(await store.hit(key, options, t0 + 1_000)).toEqual({ ok: true, retryAfterMs: 0 });
      expect(await store.hit(key, options, t0 + 1_050)).toEqual({ ok: false, retryAfterMs: 50 });
      expect(await store.hit(key, options, t0 + 2_300)).toEqual({ ok: true, retryAfterMs: 0 });
    });

    it("keeps keys apart", async () => {
      const store = createStore();
      const t0 = Date.now();
      const single = { limit: 1, windowMs: 1_000 };
      const [first, second] = [freshKey("apart"), freshKey("apart")];
      expect((await store.hit(first, single, t0)).ok).toBe(true);
      expect((await store.hit(second, single, t0)).ok).toBe(true);
      expect((await store.hit(first, single, t0 + 1)).ok).toBe(false);
    });
  });

  describe("database store", () => {
    const extraClients: PrismaClient[] = [];

    afterAll(async () => {
      await Promise.all(extraClients.map((client) => client.$disconnect()));
    });

    it("accepts exactly the limit when 20 calls race for a new key", async () => {
      const counting = countingDatabase(db);
      const store = createDatabaseRateLimitStore(counting.database);
      const key = freshKey("race-new");
      const now = Date.now();
      const options = { limit: 5, windowMs: 60_000 };

      const outcomes = await Promise.all(Array.from({ length: 20 }, () => store.hit(key, options, now)));

      expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(5);
      expect(outcomes.filter((outcome) => !outcome.ok).every((outcome) => outcome.retryAfterMs > 0)).toBe(true);
      expect(counting.lostWrites()).toBeGreaterThan(0);
      const row = await db.rateLimitBucket.findUniqueOrThrow({ where: { key } });
      expect(row.hits).toEqual([now, now, now, now, now]);
      expect(row.version).toBe(4);
    });

    it("accepts exactly the free slots when calls race on an existing key", async () => {
      const store = createDatabaseRateLimitStore(db);
      const key = freshKey("race-existing");
      const t0 = Date.now();
      const options = { limit: 5, windowMs: 60_000 };
      await store.hit(key, options, t0);
      await store.hit(key, options, t0 + 1);

      const outcomes = await Promise.all(Array.from({ length: 20 }, (_, index) => store.hit(key, options, t0 + 10 + index)));

      expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(3);
      const row = await db.rateLimitBucket.findUniqueOrThrow({ where: { key } });
      expect(row.hits).toHaveLength(5);
    });

    it("shares one count between server instances with their own connections", async () => {
      const url = process.env.DATABASE_URL;
      if (!url) throw new Error("DATABASE_URL is not set.");
      const second = new PrismaClient({ adapter: createDriverAdapter(url) });
      extraClients.push(second);
      const instances = [createDatabaseRateLimitStore(db), createDatabaseRateLimitStore(second)];
      const key = freshKey("instances");
      const now = Date.now();
      const options = { limit: 4, windowMs: 60_000 };

      const outcomes = await Promise.all(
        Array.from({ length: 12 }, (_, index) => instances[index % 2].hit(key, options, now)),
      );

      expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(4);
      // A restarted instance (a new store) still sees the count.
      expect((await createDatabaseRateLimitStore(second).hit(key, options, now + 1)).ok).toBe(false);
    });

    it("starts over when the row was swept between the read and the write", async () => {
      const key = freshKey("swept");
      const now = Date.now();
      // The hit is outside the window; `expiresAt` is ahead only so that the store's own sweep leaves the row.
      await db.rateLimitBucket.create({ data: { key, hits: [now - 5_000], expiresAt: new Date(now + 60_000) } });
      const store = createDatabaseRateLimitStore({
        rateLimitBucket: {
          ...countingDatabase(db).database.rateLimitBucket,
          // Another process deletes the expired row right after this one read it.
          findUnique: async (args: Parameters<typeof db.rateLimitBucket.findUnique>[0]) => {
            const row = await db.rateLimitBucket.findUnique(args);
            if (row) await db.rateLimitBucket.deleteMany({ where: { key } });
            return row;
          },
        },
      } as unknown as RateLimitDatabase);

      expect(await store.hit(key, { limit: 1, windowMs: 1_000 }, now)).toEqual({ ok: true, retryAfterMs: 0 });
      const row = await db.rateLimitBucket.findUniqueOrThrow({ where: { key } });
      expect(row.hits).toEqual([now]);
    });

    it("keeps a row that a hit renewed while the sweep was reading it", async () => {
      const key = freshKey("renewed");
      const now = Date.now();
      await db.rateLimitBucket.create({ data: { key, hits: [now - 5_000], expiresAt: new Date(now - 1_000) } });
      const store = createDatabaseRateLimitStore({
        rateLimitBucket: {
          ...countingDatabase(db).database.rateLimitBucket,
          // The sweep reads the expired row; a hit on another instance renews it before the delete runs.
          findMany: async () => {
            await db.rateLimitBucket.update({
              where: { key },
              data: { hits: [now], expiresAt: new Date(now + 60_000), version: { increment: 1 } },
            });
            return [{ key }];
          },
        },
      } as unknown as RateLimitDatabase);

      expect(await store.sweep(now)).toBe(0);
      expect((await db.rateLimitBucket.findUniqueOrThrow({ where: { key } })).hits).toEqual([now]);
    });

    it("treats a damaged row as empty and repairs it", async () => {
      const key = freshKey("damaged");
      const now = Date.now();
      await db.rateLimitBucket.create({ data: { key, hits: { not: "a list" }, expiresAt: new Date(now + 60_000) } });

      const store = createDatabaseRateLimitStore(db);
      expect((await store.hit(key, { limit: 1, windowMs: 60_000 }, now)).ok).toBe(true);
      expect((await db.rateLimitBucket.findUniqueOrThrow({ where: { key } })).hits).toEqual([now]);
    });

    it("deletes expired rows, at most one batch at a time and once per interval", async () => {
      const now = Date.now();
      // Start from a table without expired rows, whatever earlier tests left behind.
      await db.rateLimitBucket.deleteMany({ where: { expiresAt: { lte: new Date(now) } } });
      const prefix = freshKey("expired");
      await db.rateLimitBucket.createMany({
        data: Array.from({ length: 510 }, (_, index) => ({
          key: `${prefix}:${index}`,
          hits: [now - 120_000],
          expiresAt: new Date(now - 60_000),
        })),
      });
      const liveKey = freshKey("live");
      await db.rateLimitBucket.create({ data: { key: liveKey, hits: [now], expiresAt: new Date(now + 60_000) } });

      const store = createDatabaseRateLimitStore(db, 60_000);
      expect(await store.sweep(now)).toBe(500);
      expect(await store.sweep(now)).toBe(10);
      expect(await db.rateLimitBucket.count({ where: { key: { startsWith: prefix } } })).toBe(0);
      expect(await db.rateLimitBucket.findUnique({ where: { key: liveKey } })).not.toBeNull();

      // hit() sweeps on its first call, and again on the next one while batches come back full.
      await db.rateLimitBucket.createMany({
        data: Array.from({ length: 510 }, (_, index) => ({
          key: `${prefix}:${index}`,
          hits: [now - 120_000],
          expiresAt: new Date(now - 60_000),
        })),
      });
      const catchingUp = createDatabaseRateLimitStore(db, 60_000);
      await catchingUp.hit(freshKey("trigger"), { limit: 1, windowMs: 1_000 }, now);
      expect(await db.rateLimitBucket.count({ where: { key: { startsWith: prefix } } })).toBe(10);
      await catchingUp.hit(freshKey("trigger"), { limit: 1, windowMs: 1_000 }, now + 1);
      expect(await db.rateLimitBucket.count({ where: { key: { startsWith: prefix } } })).toBe(0);

      // Otherwise it waits for the interval before sweeping again.
      const sweeping = createDatabaseRateLimitStore(db, 60_000);
      const staleKey = freshKey("stale");
      const createStale = () =>
        db.rateLimitBucket.create({ data: { key: staleKey, hits: [now - 120_000], expiresAt: new Date(now - 60_000) } });
      await createStale();
      await sweeping.hit(freshKey("trigger"), { limit: 1, windowMs: 1_000 }, now);
      expect(await db.rateLimitBucket.findUnique({ where: { key: staleKey } })).toBeNull();
      await createStale();
      await sweeping.hit(freshKey("trigger"), { limit: 1, windowMs: 1_000 }, now + 30_000);
      expect(await db.rateLimitBucket.findUnique({ where: { key: staleKey } })).not.toBeNull();
      await sweeping.hit(freshKey("trigger"), { limit: 1, windowMs: 1_000 }, now + 60_000);
      expect(await db.rateLimitBucket.findUnique({ where: { key: staleKey } })).toBeNull();
    });
  });
});
