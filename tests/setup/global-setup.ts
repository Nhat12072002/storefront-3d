/**
 * Vitest global setup: integration tests run against a throwaway seeded database, so they can rely on
 * the catalog from docs/CATALOG-PLAN.md without touching local data. vitest.config.mts points
 * DATABASE_URL at it (see tests/setup/test-db.ts):
 *
 * - SQLite (the default): prisma/test.db, a copy of the seeded prisma/dev.db. Run `npm run db:setup`
 *   first; when prisma/dev.db is missing, integration suites skip themselves (`hasSeededDatabase`).
 * - PostgreSQL: set TEST_DATABASE_URL to a database used for nothing else: the seed empties it. This
 *   setup applies prisma/postgres/migrations to it, checks that they build exactly
 *   prisma/postgres/schema.prisma, and seeds it. The seed refuses a database that is not on localhost
 *   unless SEED_FORCE=1. The Prisma client must be generated for PostgreSQL first (docs/DATABASES.md).
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

import { databaseProviderOf, PRISMA_PATHS, type DatabaseProvider } from "../../src/lib/database-url";

import { TEST_DATABASE_FILE } from "./test-db";

const DEV_DATABASE = path.resolve("prisma/dev.db");
const TEST_DATABASE = path.resolve(TEST_DATABASE_FILE);
const GENERATED_CLIENT_CONFIG = path.resolve("src/generated/prisma/internal/class.ts");

/** The provider the generated Prisma client was built for. */
function generatedClientProvider(): string | null {
  if (!existsSync(GENERATED_CLIENT_CONFIG)) return null;
  return /"activeProvider":\s*"(\w+)"/.exec(readFileSync(GENERATED_CLIENT_CONFIG, "utf8"))?.[1] ?? null;
}

function assertClientFor(provider: DatabaseProvider): void {
  const generated = generatedClientProvider();
  if (generated === provider) return;
  throw new Error(
    `The test database is ${provider} but the Prisma client was generated for ${generated ?? "nothing"}. ` +
      `Run \`npm run db:generate\` with a ${provider} DATABASE_URL first (docs/DATABASES.md).`,
  );
}

/** Runs the Prisma CLI or the seed against `url`, quietly unless it fails. */
function run(command: string, args: string[], url: string): void {
  try {
    execFileSync(command, args, {
      // SEED_WIPE_STAFF: TEST_DATABASE_URL names a database used for nothing else, so the seed may
      // replace the staff the suites created there, even when it is not on this machine.
      env: { ...process.env, DATABASE_URL: url, DIRECT_DATABASE_URL: "", SEED_WIPE_STAFF: "1", PRISMA_HIDE_UPDATE_MESSAGE: "1" },
      stdio: "pipe",
      shell: process.platform === "win32",
    });
  } catch (error) {
    const output = error as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(`\`${[command, ...args].join(" ")}\` failed:\n${output.stdout ?? ""}${output.stderr ?? ""}`);
  }
}

/**
 * Brings the database up to the latest migration (creating it when it does not exist yet), checks the
 * migrations against the schema, then seeds it, which replaces every row the suites rely on.
 */
function setUpPostgres(url: string): void {
  assertClientFor("postgresql");
  const schema = PRISMA_PATHS.postgresql.schema;
  run("npx", ["prisma", "migrate", "deploy"], url);
  // Exit code 2 means the migrations and the schema disagree: a migration is missing or was edited.
  run("npx", ["prisma", "migrate", "diff", "--from-config-datasource", "--to-schema", schema, "--exit-code"], url);
  run("npx", ["tsx", "prisma/seed.ts"], url);
}

function setUpSqlite(): () => void {
  assertClientFor("sqlite");
  rmSync(TEST_DATABASE, { force: true });
  if (existsSync(DEV_DATABASE)) {
    copyFileSync(DEV_DATABASE, TEST_DATABASE);
  }
  return function teardown(): void {
    rmSync(TEST_DATABASE, { force: true });
  };
}

export default function setup(): (() => void) | void {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return setUpSqlite();
  if (databaseProviderOf(url) !== "postgresql") {
    throw new Error("TEST_DATABASE_URL names a PostgreSQL test database. Leave it unset to test on SQLite.");
  }
  return setUpPostgres(url);
}
