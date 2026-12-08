/**
 * Database access for the seed: where it is allowed to run, and its own Prisma client.
 *
 * The client is built the same way as src/lib/db.ts (libSQL driver adapter), but that module cannot be
 * imported here because it is marked "server-only".
 */
import { PrismaLibSql } from "@prisma/adapter-libsql";

import { PrismaClient } from "@/generated/prisma/client";

import { SeedConfigError } from "./errors";

const LOCAL_FILE_URL_PREFIX = "file:";
const PRODUCTION_ENVIRONMENT = "production";
const FORCE_FLAG_VALUE = "1";

export interface SeedTarget {
  databaseUrl: string;
  isLocalFile: boolean;
  isProduction: boolean;
  isForced: boolean;
}

/** Read where the seed would write, from the environment. Throws when DATABASE_URL is missing. */
export function readSeedTarget(env: NodeJS.ProcessEnv): SeedTarget {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new SeedConfigError("DATABASE_URL is not set. Copy .env.example to .env before seeding.");
  }
  return {
    databaseUrl,
    isLocalFile: databaseUrl.startsWith(LOCAL_FILE_URL_PREFIX),
    isProduction: env.NODE_ENV === PRODUCTION_ENVIRONMENT,
    isForced: env.SEED_FORCE === FORCE_FLAG_VALUE,
  };
}

/**
 * The seed wipes every table, so it only runs against a local SQLite file outside production.
 * SEED_FORCE=1 overrides both checks for the rare case where wiping a remote demo database is intended.
 */
export function assertSafeToSeed(target: SeedTarget): void {
  if (target.isForced) return;
  if (target.isProduction) {
    throw new SeedConfigError(
      "Refusing to seed: NODE_ENV is \"production\" and the seed deletes every row. Set SEED_FORCE=1 to override.",
    );
  }
  if (!target.isLocalFile) {
    throw new SeedConfigError(
      "Refusing to seed: DATABASE_URL is not a local \"file:\" database and the seed deletes every row. " +
        "Set SEED_FORCE=1 to override.",
    );
  }
}

export function createSeedClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaLibSql({ url: databaseUrl }),
    log: ["warn", "error"],
  });
}
