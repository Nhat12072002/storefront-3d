/**
 * The committed migrations of each provider, for tests that read or replay them: the folder names in
 * the order Prisma applies them, and each one's SQL with LF line endings (a Windows checkout may
 * have CRLF).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { PRISMA_PATHS, type DatabaseProvider } from "@/lib/database-url";

import { ACCESS_MIGRATION_NAME } from "../../scripts/db/access-migration-sql";

export const PROVIDERS: readonly DatabaseProvider[] = ["sqlite", "postgresql"];

/** Folder names, oldest first. */
export function migrationNames(provider: DatabaseProvider): string[] {
  return readdirSync(path.resolve(PRISMA_PATHS[provider].migrations), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export function readMigration(provider: DatabaseProvider, name: string): string {
  const file = path.resolve(PRISMA_PATHS[provider].migrations, name, "migration.sql");
  return readFileSync(file, "utf8").replace(/\r\n/g, "\n");
}

/** The provider's "<timestamp>_staff_access" folder. Throws unless there is exactly one. */
export function staffAccessMigration(provider: DatabaseProvider): string {
  const pattern = new RegExp(`^\\d{14}_${ACCESS_MIGRATION_NAME}$`);
  const matches = migrationNames(provider).filter((name) => pattern.test(name));
  if (matches.length !== 1) {
    throw new Error(`Expected one ${ACCESS_MIGRATION_NAME} migration for ${provider}, found ${matches.length}.`);
  }
  return matches[0];
}

/** What a 0.3.2 database has applied: every migration before staff_access. */
export function migrationsBeforeStaffAccess(provider: DatabaseProvider): string[] {
  const staffAccess = staffAccessMigration(provider);
  return migrationNames(provider).filter((name) => name < staffAccess);
}
