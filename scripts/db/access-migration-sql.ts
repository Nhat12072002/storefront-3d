/**
 * Prints the data section of the staff_access migration for one provider: the preset roles of
 * src/domain/access/presets.ts, every 0.3 admin as an Owner, one audit event per new Owner, and the
 * triggers that keep AccessEvent append-only. Prisma writes the DDL above it; this is what Prisma
 * cannot write. It was run once, while authoring the migration, and its output appended below the
 * DDL of each twin (docs/DATABASES.md, "Adding a migration"):
 *
 *   npx tsx scripts/db/access-migration-sql.ts sqlite
 *   npx tsx scripts/db/access-migration-sql.ts postgresql
 *
 * Permission lists come from code and are never typed by hand. An applied migration is frozen (Prisma
 * checksums it), so a later preset change ships as a new data migration; until then
 * tests/unit/access-migration-sql.test.ts holds both twins to this output.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AccessEventDetails } from "@/domain/access/events";
import { OWNER_ROLE_ID, PRESET_ROLES } from "@/domain/access/presets";
import type { DatabaseProvider } from "@/lib/database-url";

export const ACCESS_MIGRATION_NAME = "staff_access";
/** The first line of the data section: the tests split each twin into DDL and data here. */
export const DATA_SECTION_HEADER = "-- ===== Data: printed by scripts/db/access-migration-sql.ts =====";
/** The actor the audit log names for the rows the migration writes. */
export const MIGRATION_ACTOR_NAME = "Migration staff_access";
/** Followed by the account's id: one event per account the migration made an Owner. */
export const OWNER_EVENT_ID_PREFIX = "mig-owner-";
export const APPEND_ONLY_MESSAGE = "AccessEvent is append-only";
/**
 * The triggers that keep AccessEvent append-only. Prisma's diff ignores triggers and a SQLite table
 * rebuild drops them silently, so a test checks they still exist on the fully migrated database.
 */
export const APPEND_ONLY_TRIGGERS = {
  sqlite: { update: "AccessEvent_no_update", delete: "AccessEvent_no_delete" },
  postgresql: { change: "AccessEvent_no_change", truncate: "AccessEvent_no_truncate" },
} as const satisfies Record<DatabaseProvider, Record<string, string>>;

/**
 * A SQL text literal. Both dialects read a doubled quote as one; anything that could read differently
 * between them (a backslash on PostgreSQL without standard_conforming_strings, control characters) is
 * refused rather than escaped, since every value here comes from code.
 */
export function sqlText(value: string): string {
  const hasControlCharacter = [...value].some((character) => character.charCodeAt(0) < 0x20);
  if (value.includes("\\") || hasControlCharacter) {
    throw new Error(`Refusing to render ${JSON.stringify(value)}: no backslashes or control characters.`);
  }
  return `'${value.replaceAll("'", "''")}'`;
}

interface Dialect {
  /** The moment of the migration, in UTC, as the provider's DateTime column stores it. */
  now: string;
  /** A JSON value as the provider's Json column takes it. */
  json: (value: unknown) => string;
  /** Why the timestamps are written the way they are. */
  notes: readonly string[];
  triggers: readonly string[];
}

const DIALECTS: Readonly<Record<DatabaseProvider, Dialect>> = {
  sqlite: {
    now: "strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')",
    json: (value) => sqlText(JSON.stringify(value)),
    notes: [
      '-- DateTime text must match the libSQL adapter (arg.toISOString().replace("Z", "+00:00")), or text',
      "-- comparisons in date filters go wrong. Never CURRENT_TIMESTAMP here: it writes",
      '-- "2026-12-12 09:00:00", with no zone and no milliseconds.',
    ],
    triggers: [
      "-- Append-only audit trail. (A DELETE trigger also turns off SQLite's truncate optimization, so a",
      "-- DELETE without WHERE runs it too.) A table rebuild drops triggers: a later migration that",
      '-- redefines "AccessEvent" must create them again.',
      `CREATE TRIGGER "${APPEND_ONLY_TRIGGERS.sqlite.update}" BEFORE UPDATE ON "AccessEvent"`,
      `BEGIN SELECT RAISE(ABORT, ${sqlText(APPEND_ONLY_MESSAGE)}); END;`,
      `CREATE TRIGGER "${APPEND_ONLY_TRIGGERS.sqlite.delete}" BEFORE DELETE ON "AccessEvent"`,
      `BEGIN SELECT RAISE(ABORT, ${sqlText(APPEND_ONLY_MESSAGE)}); END;`,
    ],
  },
  postgresql: {
    now: "timezone('UTC', now())",
    json: (value) => `${sqlText(JSON.stringify(value))}::jsonb`,
    notes: [
      "-- DateTime is timestamp(3) holding UTC: timezone('UTC', now()) is UTC whatever the session's",
      "-- TimeZone, where now() alone would be cast to the session's local time.",
    ],
    triggers: [
      "-- Append-only audit trail: no UPDATE, DELETE or TRUNCATE.",
      `CREATE FUNCTION "access_event_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$`,
      `BEGIN RAISE EXCEPTION ${sqlText(APPEND_ONLY_MESSAGE)}; END;`,
      "$$;",
      `CREATE TRIGGER "${APPEND_ONLY_TRIGGERS.postgresql.change}" BEFORE UPDATE OR DELETE ON "AccessEvent"`,
      `    FOR EACH ROW EXECUTE FUNCTION "access_event_append_only"();`,
      `CREATE TRIGGER "${APPEND_ONLY_TRIGGERS.postgresql.truncate}" BEFORE TRUNCATE ON "AccessEvent"`,
      `    FOR EACH STATEMENT EXECUTE FUNCTION "access_event_append_only"();`,
    ],
  },
};

function ownerRoleName(): string {
  const owner = PRESET_ROLES.find((role) => role.id === OWNER_ROLE_ID);
  if (!owner) throw new Error(`No preset role has the Owner id ${OWNER_ROLE_ID}.`);
  return owner.name;
}

function presetRoleRows(dialect: Dialect): string[] {
  const rows = PRESET_ROLES.map((role) =>
    [
      `    (${[role.id, role.name, role.nameKey, role.description].map(sqlText).join(", ")},`,
      `     ${dialect.json(role.permissions)}, 1, ${dialect.now}, ${dialect.now})`,
    ].join("\n"),
  );
  return [
    "-- The preset roles, in the order the roles list shows them. The Owner stores no keys: it holds",
    "-- every key in code, now and later.",
    `INSERT INTO "StaffRole" ("id", "name", "nameKey", "description", "permissions", "version", "createdAt", "updatedAt") VALUES`,
    `${rows.join(",\n")};`,
  ];
}

function ownerRows(dialect: Dialect): string[] {
  const details = {
    from: null,
    to: { id: OWNER_ROLE_ID, name: ownerRoleName() },
    via: "migration",
  } satisfies AccessEventDetails<"user.role_changed">;
  return [
    "-- Every 0.3 admin becomes an Owner. Customers stay customers: no row.",
    `INSERT INTO "StaffMember" ("userId", "roleId", "assignedAt", "assignedById")`,
    `SELECT "id", ${sqlText(OWNER_ROLE_ID)}, ${dialect.now}, NULL FROM "User" WHERE "role" = 'ADMIN';`,
    "",
    "-- The audit log starts with how each Owner got the role.",
    `INSERT INTO "AccessEvent" ("id", "createdAt", "action", "outcome", "actorId", "actorName", "actorEmail", "actorRole",`,
    `    "targetType", "targetId", "targetName", "targetEmail", "details", "ipAddress")`,
    `SELECT ${sqlText(OWNER_EVENT_ID_PREFIX)} || "id", ${dialect.now}, 'user.role_changed', 'done',`,
    `    NULL, ${sqlText(MIGRATION_ACTOR_NAME)}, NULL, NULL,`,
    `    'user', "id", "firstName" || ' ' || "lastName", "email", ${dialect.json(details)}, NULL`,
    `FROM "User" WHERE "role" = 'ADMIN';`,
  ];
}

/** The data section of the provider's twin, from its header line to its final newline. */
export function renderAccessMigrationData(provider: DatabaseProvider): string {
  const dialect = DIALECTS[provider];
  const sections = [
    [DATA_SECTION_HEADER, ...dialect.notes],
    presetRoleRows(dialect),
    ownerRows(dialect),
    dialect.triggers,
  ];
  return `${sections.map((lines) => lines.join("\n")).join("\n\n")}\n`;
}

function isProvider(value: string | undefined): value is DatabaseProvider {
  return value === "sqlite" || value === "postgresql";
}

function main(argv: readonly string[]): void {
  const [provider] = argv;
  if (!isProvider(provider)) {
    console.error("Usage: npx tsx scripts/db/access-migration-sql.ts sqlite|postgresql");
    process.exitCode = 1;
    return;
  }
  process.stdout.write(renderAccessMigrationData(provider));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
