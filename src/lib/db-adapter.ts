/**
 * The Prisma driver adapter for DATABASE_URL: `@prisma/adapter-pg` (node-postgres) for PostgreSQL,
 * `@prisma/adapter-libsql` for a SQLite file or a libSQL server. Shared by src/lib/db.ts and the seed
 * (prisma/seed-data/support/client.ts), which cannot import that "server-only" module.
 *
 * The generated client must match: `npm run db:generate` picks the schema from the same URL
 * (prisma7.config.ts). With a mismatch Prisma refuses the adapter on the first query.
 */
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaPg } from "@prisma/adapter-pg";

import { databaseProviderOf } from "./database-url";

/** Prisma's own URL parameter for the PostgreSQL schema; node-postgres does not know it. */
const SCHEMA_PARAMETER = "schema";

function createPostgresAdapter(url: string): PrismaPg {
  const connection = new URL(url);
  const schema = connection.searchParams.get(SCHEMA_PARAMETER);
  connection.searchParams.delete(SCHEMA_PARAMETER);
  return new PrismaPg({ connectionString: connection.toString() }, schema ? { schema } : undefined);
}

/**
 * `authToken` is for a hosted libSQL database (Turso: a `libsql://` URL and DATABASE_AUTH_TOKEN); a local
 * file needs none. Not exercised by the test suite: see docs/DATABASES.md.
 */
function createLibSqlAdapter(url: string, authToken: string | undefined): PrismaLibSql {
  return new PrismaLibSql(authToken ? { url, authToken } : { url });
}

export function createDriverAdapter(url: string, env: NodeJS.ProcessEnv = process.env): PrismaPg | PrismaLibSql {
  return databaseProviderOf(url) === "postgresql"
    ? createPostgresAdapter(url)
    : createLibSqlAdapter(url, env.DATABASE_AUTH_TOKEN || undefined);
}
