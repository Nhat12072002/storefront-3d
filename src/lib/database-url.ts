/**
 * Which database DATABASE_URL names. The store runs on SQLite (a local file, or libSQL/Turso) and on
 * PostgreSQL; the URL alone chooses, and every place that depends on the choice asks here: the Prisma
 * config (schema and migrations), the driver adapter (src/lib/db-adapter.ts) and the few queries that
 * differ between the two (src/server/db/dialect.ts). See docs/DATABASES.md.
 *
 * No "server-only" marker: the Prisma config, the seed and the test setup import it too. It never
 * prints a URL, which can hold a password.
 */

export type DatabaseProvider = "sqlite" | "postgresql";

/** The schema and migrations Prisma Migrate uses for each provider, relative to the project root. */
export const PRISMA_PATHS: Readonly<Record<DatabaseProvider, { schema: string; migrations: string }>> = {
  sqlite: { schema: "prisma/schema.prisma", migrations: "prisma/migrations" },
  postgresql: { schema: "prisma/postgres/schema.prisma", migrations: "prisma/postgres/migrations" },
};

const POSTGRES_SCHEMES: ReadonlySet<string> = new Set(["postgres:", "postgresql:"]);
/** `file:` is a local SQLite file; the others reach a libSQL server (Turso, sqld). */
const SQLITE_SCHEMES: ReadonlySet<string> = new Set(["file:", "libsql:", "http:", "https:", "ws:", "wss:"]);

/** The scheme of a URL, lower case with its colon ("file:"), or null when there is none. */
function schemeOf(url: string): string | null {
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(url.trim());
  return match ? `${match[1].toLowerCase()}:` : null;
}

/** The provider a database URL belongs to. Throws, naming only the scheme, for anything else. */
export function databaseProviderOf(url: string): DatabaseProvider {
  const scheme = schemeOf(url);
  if (scheme && POSTGRES_SCHEMES.has(scheme)) return "postgresql";
  if (scheme && SQLITE_SCHEMES.has(scheme)) return "sqlite";
  throw new Error(
    `DATABASE_URL must start with file: or libsql: (SQLite) or postgresql:// (PostgreSQL); ` +
      `it starts with ${scheme ? `"${scheme}"` : "no scheme"}.`,
  );
}

/** True for a local SQLite file (`file:`), the only database the demo seed wipes without being forced. */
export function isLocalSqliteFile(url: string): boolean {
  return schemeOf(url) === "file:";
}

const LOCAL_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/** True for a PostgreSQL server on this machine (localhost, 127.0.0.1 or ::1). */
export function isLocalPostgres(url: string): boolean {
  if (databaseProviderOf(url) !== "postgresql") return false;
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}
