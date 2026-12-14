/**
 * Database access for the seed: where it is allowed to run, and its own Prisma client.
 *
 * The client gets the same driver adapter as src/lib/db.ts (src/lib/db-adapter.ts picks libSQL or
 * PostgreSQL from DATABASE_URL), but that module cannot be imported here because it is marked
 * "server-only".
 */
import { PrismaClient } from "@/generated/prisma/client";
import { createDriverAdapter } from "@/lib/db-adapter";
import { isLocalPostgres, isLocalSqliteFile } from "@/lib/database-url";

import { SeedConfigError } from "./errors";

const PRODUCTION_ENVIRONMENT = "production";
const FORCE_FLAG_VALUE = "1";

export interface SeedTarget {
  databaseUrl: string;
  /** A SQLite file, or a PostgreSQL server on this machine. */
  isLocal: boolean;
  isProduction: boolean;
  isForced: boolean;
  /** SEED_WIPE_STAFF=1: a remote database where staff have used the admin may be wiped too. */
  wipesStaff: boolean;
}

/** Read where the seed would write, from the environment. Throws when DATABASE_URL is missing. */
export function readSeedTarget(env: NodeJS.ProcessEnv): SeedTarget {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new SeedConfigError("DATABASE_URL is not set. Copy .env.example to .env before seeding.");
  }
  return {
    databaseUrl,
    isLocal: isLocalSqliteFile(databaseUrl) || isLocalPostgres(databaseUrl),
    isProduction: env.NODE_ENV === PRODUCTION_ENVIRONMENT,
    isForced: env.SEED_FORCE === FORCE_FLAG_VALUE,
    wipesStaff: env.SEED_WIPE_STAFF === FORCE_FLAG_VALUE,
  };
}

/** How many audit rows name a person who acted: a staff member, through the admin. Script rows name none. */
export function countStaffActions(client: Pick<PrismaClient, "accessEvent">): Promise<number> {
  return client.accessEvent.count({ where: { actorId: { not: null } } });
}

/**
 * The seed wipes every table, so it only runs against a local database outside production: a SQLite
 * "file:" URL or a PostgreSQL server on localhost. SEED_FORCE=1 overrides both checks for the rare
 * case where wiping a remote demo database is intended.
 *
 * A remote database where staff have used the admin (an audit row names who acted) holds real staff
 * accounts and roles, which the seed would delete: that also needs SEED_WIPE_STAFF=1. `readStaffActions`
 * (countStaffActions on the seed's client) is only called for a forced remote target.
 */
export async function assertSafeToSeed(target: SeedTarget, readStaffActions: () => Promise<number>): Promise<void> {
  if (!target.isForced && target.isProduction) {
    throw new SeedConfigError(
      "Refusing to seed: NODE_ENV is \"production\" and the seed deletes every row. Set SEED_FORCE=1 to override.",
    );
  }
  if (!target.isForced && !target.isLocal) {
    throw new SeedConfigError(
      "Refusing to seed: DATABASE_URL is not a local database (a \"file:\" SQLite file or PostgreSQL on " +
        "localhost) and the seed deletes every row. Set SEED_FORCE=1 to override.",
    );
  }
  if (target.isLocal || target.wipesStaff) return;
  const staffActions = await readStaffActions();
  if (staffActions > 0) {
    throw new SeedConfigError(
      `Refusing to seed: staff have used the admin on this database (${staffActions} audit ` +
        `${staffActions === 1 ? "row names" : "rows name"} who acted), ` +
        "and the seed deletes every staff account and custom role. Set SEED_WIPE_STAFF=1 as well as SEED_FORCE=1 to override.",
    );
  }
}

export function createSeedClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({ adapter: createDriverAdapter(databaseUrl), log: ["warn", "error"] });
}
