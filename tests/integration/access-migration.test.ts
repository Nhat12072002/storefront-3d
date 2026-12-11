import { randomBytes } from "node:crypto";

import { PrismaPg } from "@prisma/adapter-pg";
import { Client as PostgresClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { describeAccessEvent, parseAccessEvent } from "@/domain/access/events";
import { OWNER_ROLE_ID, PRESET_ROLES } from "@/domain/access/presets";
import { PrismaClient } from "@/generated/prisma/client";
import { databaseProviderOf, type DatabaseProvider } from "@/lib/database-url";

import {
  APPEND_ONLY_MESSAGE,
  APPEND_ONLY_TRIGGERS,
  MIGRATION_ACTOR_NAME,
  OWNER_EVENT_ID_PREFIX,
} from "../../scripts/db/access-migration-sql";
import { migrationsBeforeStaffAccess, readMigration, staffAccessMigration } from "../support/migrations";

import { createScratchSqlite } from "./support/scratch-sqlite";

/**
 * The staff_access migration on a 0.3.2 database. Each half builds a fresh database from the earlier
 * migrations, writes rows the way 0.3.2 wrote them (an admin with a session and an order, two
 * customers, one with an address), applies staff_access, checks the rows, and reads them back through
 * Prisma, which proves the stored DateTime and JSON formats. Each half needs the Prisma client
 * generated for its provider, so it runs in that provider's test run: SQLite in a temporary file,
 * PostgreSQL in a throwaway schema of the TEST_DATABASE_URL database.
 */

/** Raw SQL against the database under test, through its own driver. */
interface MigrationDatabase {
  /** A script of several statements, run the way Prisma Migrate runs a migration. */
  run: (sql: string) => Promise<void>;
  rows: (sql: string) => Promise<Record<string, unknown>[]>;
  /** The names of the triggers on "AccessEvent", sorted. */
  triggers: () => Promise<string[]>;
  prisma: () => PrismaClient;
  close: () => Promise<void>;
}

const SETUP_TIMEOUT_MS = 60_000;
/** Room for a PostgreSQL server whose clock is not quite the test machine's. */
const CLOCK_SKEW_MS = 5 * 60_000;

/** How 0.3.2's libSQL adapter wrote DateTime. PostgreSQL ignores the offset of a timestamp literal: it is UTC anyway. */
const WRITTEN_AT = "2026-12-01T09:30:00.000+00:00";
const ADMIN = { id: "legacy-admin", email: "ada.lindqvist@sotto.example", name: "Ada Lindqvist" };

/** Rows shaped as 0.3.2 wrote them, in SQL that both providers read. */
const LEGACY_ROWS = `
INSERT INTO "User" ("id", "email", "passwordHash", "firstName", "lastName", "role", "marketingOptIn", "createdAt", "updatedAt") VALUES
  ('${ADMIN.id}', '${ADMIN.email}', 'hash', 'Ada', 'Lindqvist', 'ADMIN', false, '${WRITTEN_AT}', '${WRITTEN_AT}'),
  ('legacy-customer-1', 'bo.berg@sotto.example', 'hash', 'Bo', 'Berg', 'CUSTOMER', true, '${WRITTEN_AT}', '${WRITTEN_AT}'),
  ('legacy-customer-2', 'cy.dahl@sotto.example', 'hash', 'Cy', 'Dahl', 'CUSTOMER', false, '${WRITTEN_AT}', '${WRITTEN_AT}');
INSERT INTO "Session" ("id", "tokenHash", "userId", "expiresAt", "lastSeenAt", "createdAt") VALUES
  ('legacy-session', 'token-hash', '${ADMIN.id}', '2026-12-31T09:30:00.000+00:00', '${WRITTEN_AT}', '${WRITTEN_AT}');
INSERT INTO "Address" ("id", "userId", "firstName", "lastName", "line1", "city", "postalCode", "country",
  "isDefaultShipping", "isDefaultBilling", "createdAt", "updatedAt") VALUES
  ('legacy-address', 'legacy-customer-1', 'Bo', 'Berg', 'Strandvejen 1', 'Copenhagen', '2100', 'DK', true, true, '${WRITTEN_AT}', '${WRITTEN_AT}');
INSERT INTO "Order" ("id", "number", "userId", "email", "status", "paymentStatus", "subtotal", "shippingTotal", "taxTotal",
  "grandTotal", "shippingMethodName", "shippingAddress", "billingAddress", "placedAt", "createdAt", "updatedAt") VALUES
  ('legacy-order', 'SOT-LEGACY', '${ADMIN.id}', '${ADMIN.email}', 'PAID', 'SUCCEEDED', 12900, 0, 0, 12900, 'Standard',
   '{"city":"Copenhagen"}', '{"city":"Copenhagen"}', '${WRITTEN_AT}', '${WRITTEN_AT}', '${WRITTEN_AT}');
`;

/** libSQL returns Json columns as text, node-postgres as the parsed value. */
const jsonValue = (value: unknown): unknown => (typeof value === "string" ? JSON.parse(value) : value);

function byId(a: { id: unknown }, b: { id: unknown }): number {
  const [left, right] = [String(a.id), String(b.id)];
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

const PRESETS_AS_STORED = PRESET_ROLES.map((role) => ({
  id: role.id,
  name: role.name,
  nameKey: role.nameKey,
  description: role.description,
  permissions: [...role.permissions],
  version: 1,
})).sort(byId);

function openSqlite(): Promise<MigrationDatabase> {
  const scratch = createScratchSqlite("access-migration");
  return Promise.resolve({
    run: async (sql) => {
      await scratch.client.executeMultiple(sql);
    },
    rows: async (sql) => (await scratch.client.execute(sql)).rows.map((row) => ({ ...row })),
    triggers: async () => {
      const result = await scratch.client.execute(
        `SELECT "name" FROM "sqlite_master" WHERE "type" = 'trigger' AND "tbl_name" = 'AccessEvent'`,
      );
      return result.rows.map((row) => String(row.name)).sort();
    },
    prisma: scratch.prisma,
    close: scratch.close,
  });
}

async function openPostgres(url: string): Promise<MigrationDatabase> {
  // Prisma's own ?schema= parameter means nothing to node-postgres (src/lib/db-adapter.ts).
  const connection = new URL(url);
  connection.searchParams.delete("schema");
  const connectionString = connection.toString();
  const schema = `access_mig_${randomBytes(6).toString("hex")}`;
  const client = new PostgresClient({ connectionString });
  await client.connect();
  await client.query(`CREATE SCHEMA "${schema}"`);
  await client.query(`SET search_path TO "${schema}"`);
  // UTC+14: a migration that stored the session's local time rather than UTC would be 14 hours out.
  await client.query(`SET TIME ZONE 'Pacific/Kiritimati'`);
  const prismaClients: PrismaClient[] = [];
  return {
    run: async (sql) => {
      await client.query(sql);
    },
    rows: async (sql) => (await client.query(sql)).rows,
    triggers: async () => {
      const result = await client.query<{ name: string }>(
        `SELECT "tgname"::text AS "name" FROM "pg_trigger" WHERE "tgrelid" = '"AccessEvent"'::regclass AND NOT "tgisinternal"`,
      );
      return result.rows.map((row) => row.name).sort();
    },
    prisma: () => {
      const adapter = new PrismaPg({ connectionString, options: `-c search_path=${schema}` }, { schema });
      const prisma = new PrismaClient({ adapter });
      prismaClients.push(prisma);
      return prisma;
    },
    close: async () => {
      await Promise.all(prismaClients.map((prisma) => prisma.$disconnect()));
      await client.query(`DROP SCHEMA "${schema}" CASCADE`);
      await client.end();
    },
  };
}

function describeMigration(provider: DatabaseProvider, open: () => Promise<MigrationDatabase>): void {
  let database: MigrationDatabase;
  let migratedFrom: Date;
  let migratedUntil: Date;

  beforeAll(async () => {
    database = await open();
    for (const name of migrationsBeforeStaffAccess(provider)) await database.run(readMigration(provider, name));
    await database.run(LEGACY_ROWS);
    migratedFrom = new Date(Date.now() - CLOCK_SKEW_MS);
    await database.run(readMigration(provider, staffAccessMigration(provider)));
    migratedUntil = new Date(Date.now() + CLOCK_SKEW_MS);
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    await database?.close();
  });

  it("inserts the seven preset roles", async () => {
    const roles = await database.rows(`SELECT "id", "name", "nameKey", "description", "permissions", "version" FROM "StaffRole"`);
    const stored = roles.map(({ id, name, nameKey, description, permissions, version }) => ({
      id,
      name,
      nameKey,
      description,
      permissions: jsonValue(permissions),
      version: Number(version),
    }));
    expect(stored.sort(byId)).toEqual(PRESETS_AS_STORED);
  });

  it("makes the 0.3 admin an Owner and leaves the customers without a role", async () => {
    const members = await database.rows(`SELECT "userId", "roleId", "assignedById" FROM "StaffMember"`);
    expect(members).toEqual([{ userId: ADMIN.id, roleId: OWNER_ROLE_ID, assignedById: null }]);
  });

  it("keeps every account as it was, User.role included, with sessions, orders and addresses", async () => {
    const users = await database.rows(`SELECT "id", "role", "disabledAt", "passwordChangeRequired" FROM "User"`);
    // SQLite has no boolean type: the column reads back as 0 or 1.
    const accounts = users.map(({ id, role, disabledAt, passwordChangeRequired }) => ({
      id,
      role,
      disabledAt,
      passwordChangeRequired: Boolean(passwordChangeRequired),
    }));
    expect(accounts.sort(byId)).toEqual([
      { id: ADMIN.id, role: "ADMIN", disabledAt: null, passwordChangeRequired: false },
      { id: "legacy-customer-1", role: "CUSTOMER", disabledAt: null, passwordChangeRequired: false },
      { id: "legacy-customer-2", role: "CUSTOMER", disabledAt: null, passwordChangeRequired: false },
    ]);
    expect(await database.rows(`SELECT "id", "userId" FROM "Session"`)).toEqual([{ id: "legacy-session", userId: ADMIN.id }]);
    expect(await database.rows(`SELECT "id", "userId" FROM "Order"`)).toEqual([{ id: "legacy-order", userId: ADMIN.id }]);
    expect(await database.rows(`SELECT "id", "userId" FROM "Address"`)).toEqual([
      { id: "legacy-address", userId: "legacy-customer-1" },
    ]);
  });

  it("records how the admin became an Owner, as the audit log reads it", async () => {
    const events = await database.rows(
      `SELECT "id", "action", "outcome", "actorId", "actorName", "actorEmail", "actorRole", "targetType", "targetId",
        "targetName", "targetEmail", "details", "ipAddress" FROM "AccessEvent"`,
    );
    expect(events).toHaveLength(1);
    const [{ details, ...event }] = events;
    expect(event).toEqual({
      id: `${OWNER_EVENT_ID_PREFIX}${ADMIN.id}`,
      action: "user.role_changed",
      outcome: "done",
      actorId: null,
      actorName: MIGRATION_ACTOR_NAME,
      actorEmail: null,
      actorRole: null,
      targetType: "user",
      targetId: ADMIN.id,
      targetName: ADMIN.name,
      targetEmail: ADMIN.email,
      ipAddress: null,
    });
    expect(parseAccessEvent("user.role_changed", jsonValue(details))?.details).toEqual({
      from: null,
      to: { id: OWNER_ROLE_ID, name: "Owner" },
      via: "migration",
    });
    expect(describeAccessEvent({ action: "user.role_changed", targetName: ADMIN.name, details: jsonValue(details) })).toBe(
      "Gave Ada Lindqvist the Owner role",
    );
  });

  it("makes the audit trail append-only", async () => {
    expect(await database.triggers()).toEqual(Object.values(APPEND_ONLY_TRIGGERS[provider]).sort());
    await expect(database.run(`UPDATE "AccessEvent" SET "outcome" = 'refused'`)).rejects.toThrow(APPEND_ONLY_MESSAGE);
    await expect(database.run(`DELETE FROM "AccessEvent"`)).rejects.toThrow(APPEND_ONLY_MESSAGE);
    expect(await database.rows(`SELECT "outcome" FROM "AccessEvent"`)).toEqual([{ outcome: "done" }]);
  });

  it.runIf(provider === "postgresql")("refuses to empty the audit trail", async () => {
    await expect(database.run(`TRUNCATE "AccessEvent"`)).rejects.toThrow(APPEND_ONLY_MESSAGE);
    expect(await database.rows(`SELECT "id" FROM "AccessEvent"`)).toHaveLength(1);
  });

  it.runIf(provider === "sqlite")("writes DateTime text exactly as the libSQL adapter does", async () => {
    const stamps = await database.rows(
      `SELECT "createdAt" AS "at" FROM "StaffRole" UNION ALL SELECT "assignedAt" FROM "StaffMember"
       UNION ALL SELECT "createdAt" FROM "AccessEvent"`,
    );
    for (const { at } of stamps) expect(at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}\+00:00$/);
  });

  it("reads back through Prisma, with dates in UTC that date filters find", async () => {
    const prisma = database.prisma();
    // On SQLite the filter compares text, so it also proves the format: CURRENT_TIMESTAMP's
    // "2026-12-12 09:00:00" sorts before any "2026-12-12T…" bound and would be missed.
    const window = { gte: migratedFrom, lte: migratedUntil };
    const roles = await prisma.staffRole.findMany({ where: { createdAt: window, updatedAt: window } });
    expect(roles.map(({ id, permissions }) => ({ id, permissions })).sort(byId)).toEqual(
      PRESETS_AS_STORED.map(({ id, permissions }) => ({ id, permissions })),
    );
    const admin = await prisma.user.findUniqueOrThrow({
      where: { id: ADMIN.id },
      select: { role: true, disabledAt: true, passwordChangeRequired: true, staffMembership: { select: { roleId: true } } },
    });
    expect(admin).toEqual({ role: "ADMIN", disabledAt: null, passwordChangeRequired: false, staffMembership: { roleId: OWNER_ROLE_ID } });
    expect(await prisma.staffMember.count({ where: { assignedAt: window } })).toBe(1);
    const events = await prisma.accessEvent.findMany({ where: { createdAt: window }, select: { id: true, details: true } });
    expect(events).toEqual([
      { id: `${OWNER_EVENT_ID_PREFIX}${ADMIN.id}`, details: { from: null, to: { id: OWNER_ROLE_ID, name: "Owner" }, via: "migration" } },
    ]);
  });
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const postgresUrl = testDatabaseUrl && databaseProviderOf(testDatabaseUrl) === "postgresql" ? testDatabaseUrl : null;

describe.skipIf(postgresUrl !== null)("the staff_access migration on SQLite", () => {
  describeMigration("sqlite", openSqlite);
});

describe.runIf(postgresUrl !== null)("the staff_access migration on PostgreSQL", () => {
  describeMigration("postgresql", () => openPostgres(postgresUrl ?? ""));
});
