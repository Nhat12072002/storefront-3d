import path from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Unit + integration tests.
 * - Pure logic (src/domain, src/lib) runs as-is.
 * - Server modules can be imported thanks to the `server-only` and `next/cache` stubs.
 *   Tests that touch the database run against prisma/test.db, a copy of the seeded dev database
 *   made by tests/setup/global-setup.ts (see tests/setup/test-db.ts), or against the PostgreSQL
 *   database TEST_DATABASE_URL names, which that setup resets and seeds (docs/DATABASES.md).
 */
export default defineConfig({
  resolve: {
    alias: [
      { find: "server-only", replacement: path.resolve(rootDir, "tests/stubs/server-only.ts") },
      { find: "next/cache", replacement: path.resolve(rootDir, "tests/stubs/next-cache.ts") },
      { find: /^@\//, replacement: `${path.resolve(rootDir, "src")}/` },
    ],
  },
  test: {
    environment: "node",
    globalSetup: ["tests/setup/global-setup.ts"],
    // TEST_SQLITE_FILE gives a run its own copy (tests/setup/test-db.ts); it must stay under prisma/.
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL || `file:./${process.env.TEST_SQLITE_FILE || "prisma/test.db"}` },
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts", "src/**/*.test.ts"],
    // Integration tests share one database, so run test files one at a time.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
