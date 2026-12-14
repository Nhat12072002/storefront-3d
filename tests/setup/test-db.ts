/**
 * Helpers for integration tests. The database is the one prepared by tests/setup/global-setup.ts:
 * vitest.config.mts points DATABASE_URL at prisma/test.db, or at TEST_DATABASE_URL when that names a
 * PostgreSQL database.
 */
import { existsSync } from "node:fs";
import path from "node:path";

import { databaseProviderOf } from "../../src/lib/database-url";

/**
 * The SQLite test database, a copy of the seeded dev database. TEST_SQLITE_FILE names another file
 * under prisma/ (prisma/test-catalog.db, say) so that two runs in one checkout neither replace nor
 * delete each other's copy.
 */
export const TEST_DATABASE_FILE = process.env.TEST_SQLITE_FILE || "prisma/test.db";

const url = process.env.DATABASE_URL;

/** True when the suites run on PostgreSQL (TEST_DATABASE_URL), false on the SQLite copy. */
const isPostgresTestRun: boolean = Boolean(url) && databaseProviderOf(url ?? "") === "postgresql";

/**
 * False when the dev database was never created/seeded; integration suites use this to skip. On
 * PostgreSQL the global setup seeds the database or fails the run, so it is always there.
 */
export const hasSeededDatabase: boolean = isPostgresTestRun || existsSync(path.resolve(TEST_DATABASE_FILE));
