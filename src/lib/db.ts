import "server-only";

import { Prisma, PrismaClient } from "@/generated/prisma/client";

import { createDriverAdapter } from "./db-adapter";
import { databaseProviderOf, type DatabaseProvider } from "./database-url";

/**
 * Single PrismaClient per server process, on SQLite or PostgreSQL as DATABASE_URL says
 * (docs/DATABASES.md). In development Next.js hot-reloads modules, so the instance is cached on
 * globalThis to avoid exhausting SQLite file handles and PostgreSQL connections.
 *
 * The cached client is kept only while the generated client describes the same schema. After a
 * pull with a new migration, `prisma generate` rewrites the client under a running `next dev`;
 * a client kept from before would refuse every new model and column (a page selecting one fails
 * with "Unknown field"), so the reloaded module starts a client for the new schema instead.
 */
interface CachedPrisma {
  client: PrismaClient;
  schema: string;
}

const globalForPrisma = globalThis as unknown as { sottoPrisma?: CachedPrisma };

/** The models and columns the generated client knows: it changes whenever the schema does. */
export function generatedSchemaFingerprint(): string {
  const columns = Object.entries(Prisma)
    .filter(([name]) => name.endsWith("ScalarFieldEnum"))
    .map(([name, fields]) => `${name}:${Object.keys(fields as object).join(",")}`)
    .sort();
  return [Object.keys(Prisma.ModelName).sort().join(","), ...columns].join("\n");
}

function readDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and run `npm run db:setup`.");
  }
  return url;
}

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    adapter: createDriverAdapter(readDatabaseUrl()),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

/** Development and tests: the cached client while the schema is unchanged, else a new one. */
function cachedPrismaClient(): PrismaClient {
  const schema = generatedSchemaFingerprint();
  const cached = globalForPrisma.sottoPrisma;
  if (cached?.schema === schema) return cached.client;
  // The old client's queries are already wrong for the new schema; let its connections go.
  if (cached) {
    void cached.client.$disconnect().catch(() => undefined);
    if (process.env.NODE_ENV === "development") console.info("[db] The generated client changed; using a new database client.");
  }
  const client = createPrismaClient();
  globalForPrisma.sottoPrisma = { client, schema };
  return client;
}

export const db: PrismaClient = process.env.NODE_ENV === "production" ? createPrismaClient() : cachedPrismaClient();

/** The database behind `db`, for the few queries written differently per provider (src/server/db/dialect.ts). */
export const databaseProvider: DatabaseProvider = databaseProviderOf(readDatabaseUrl());
