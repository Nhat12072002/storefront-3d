/**
 * Helpers for integration tests. The database is the copy created by tests/setup/global-setup.ts
 * (DATABASE_URL is pointed at prisma/test.db by vitest.config.mts).
 */
import { existsSync } from "node:fs";
import path from "node:path";

/** False when the dev database was never created/seeded; integration suites use this to skip. */
export const hasSeededDatabase: boolean = existsSync(path.resolve("prisma/test.db"));
