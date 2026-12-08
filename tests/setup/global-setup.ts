/**
 * Vitest global setup: integration tests run against a throwaway copy of the seeded dev database,
 * so they can rely on the catalog from docs/CATALOG-PLAN.md without touching local data.
 * Run `npm run db:setup` first; when prisma/dev.db is missing, integration suites skip themselves
 * (see tests/setup/test-db.ts → `hasSeededDatabase`).
 */
import { copyFileSync, existsSync, rmSync } from "node:fs";
import path from "node:path";

const DEV_DATABASE = path.resolve("prisma/dev.db");
const TEST_DATABASE = path.resolve("prisma/test.db");

export default function setup(): () => void {
  rmSync(TEST_DATABASE, { force: true });
  if (existsSync(DEV_DATABASE)) {
    copyFileSync(DEV_DATABASE, TEST_DATABASE);
  }
  return function teardown(): void {
    rmSync(TEST_DATABASE, { force: true });
  };
}
