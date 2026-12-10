import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

/**
 * In development the database client is cached on globalThis across hot reloads, but only while
 * the generated client describes the same schema: a `prisma generate` under a running `next dev`
 * must not leave pages querying through a client that refuses the new columns.
 */
interface CachedPrisma {
  client: { $disconnect: () => Promise<void> };
  schema: string;
}

const globalForPrisma = globalThis as unknown as { sottoPrisma?: CachedPrisma };
const created: { $disconnect: () => Promise<void> }[] = [];

async function loadDb() {
  vi.resetModules();
  const loaded = await import("@/lib/db");
  created.push(loaded.db);
  return loaded;
}

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await Promise.all(created.map((client) => client.$disconnect()));
});

describe("the development database client", () => {
  it("knows every model and column of the generated client", async () => {
    const { generatedSchemaFingerprint } = await loadDb();
    const fingerprint = generatedSchemaFingerprint();
    expect(fingerprint).toContain("ProductScalarFieldEnum:");
    expect(fingerprint).toMatch(/ProductScalarFieldEnum:[^\n]*\bsocialImageUrl\b/);
    expect(fingerprint).toMatch(/StoreSettingScalarFieldEnum:key,value,updatedAt/);
    expect(generatedSchemaFingerprint()).toBe(fingerprint);
  });

  it("is kept across reloads while the schema is the same", async () => {
    const first = await loadDb();
    const second = await loadDb();
    expect(second.db).toBe(first.db);
  });

  it("is replaced, and the old one let go, once the generated schema changed", async () => {
    const { db: current } = await loadDb();
    const disconnect = vi.fn(async () => undefined);
    const stale = { $disconnect: disconnect };
    globalForPrisma.sottoPrisma = { client: stale, schema: "the schema before the last prisma generate" };

    const reloaded = await loadDb();

    expect(reloaded.db).not.toBe(stale);
    expect(reloaded.db).not.toBe(current);
    expect(disconnect).toHaveBeenCalledOnce();
    expect(globalForPrisma.sottoPrisma?.client).toBe(reloaded.db);
    expect(globalForPrisma.sottoPrisma?.schema).toBe(reloaded.generatedSchemaFingerprint());
  });
});
