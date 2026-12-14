import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { verifyPassword } from "@/lib/auth/password";
import { databaseProvider } from "@/lib/db";

import { STAFF_TEST_PROFILES } from "../../prisma/seed-data/people/accounts";
import { COMMAND_LINE_ACTOR_NAME } from "../../prisma/seed-data/support/audit";
import type { ScriptIo } from "../../scripts/db/script-support";
import { runSeedStaff } from "../../scripts/db/seed-staff";
import { migrationNames } from "../support/migrations";

import { createScratchSqlite, type ScratchSqlite } from "./support/scratch-sqlite";

/**
 * `npm run db:seed:staff` on a database every migration built, as production has it: a scratch SQLite
 * file, handed to the script in place of the URL it would open. The URL in the environment still
 * decides whether the target counts as local.
 */
describe.runIf(databaseProvider === "sqlite")("npm run db:seed:staff", () => {
  const SCRIPT_TIMEOUT_MS = 60_000;
  const PASSWORD = "a strong staff passphrase";
  const BASE_ENV = { DATABASE_URL: "file:./prisma/never-opened.db", SEED_ADMIN_EMAIL: "owner@shop.example", NODE_ENV: "test" as const };
  let scratch: ScratchSqlite;
  let prisma: PrismaClient;

  function scriptIo(env: Record<string, string>, log: string[] = []): ScriptIo {
    return { env: { ...BASE_ENV, ...env }, log: (line) => log.push(line), connect: () => scratch.prisma() };
  }

  beforeAll(async () => {
    scratch = createScratchSqlite("seed-staff");
    await scratch.migrate(migrationNames("sqlite"));
    prisma = scratch.prisma();
  });

  afterAll(async () => {
    await scratch?.close();
  });

  it("creates an account per configured preset with its role, and records each one", { timeout: SCRIPT_TIMEOUT_MS }, async () => {
    const log: string[] = [];
    const viewerPassword = "the viewer's own passphrase";
    const report = await runSeedStaff(
      [],
      scriptIo({ SEED_STAFF_PASSWORD: PASSWORD, SEED_STAFF_VIEWER_EMAIL: "noor@shop.example", SEED_STAFF_VIEWER_PASSWORD: viewerPassword }, log),
    );
    expect(report.restoredRoles).toEqual([]);
    expect(report.accounts.map(({ roleId, email, outcome }) => ({ roleId, email, outcome }))).toEqual([
      { roleId: "role-admin", email: "staff-admin@shop.example", outcome: "created" },
      { roleId: "role-manager", email: "manager@shop.example", outcome: "created" },
      { roleId: "role-catalog", email: "catalog@shop.example", outcome: "created" },
      { roleId: "role-warehouse", email: "warehouse@shop.example", outcome: "created" },
      { roleId: "role-support", email: "support@shop.example", outcome: "created" },
      { roleId: "role-viewer", email: "noor@shop.example", outcome: "created" },
    ]);

    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        passwordHash: true,
        passwordChangeRequired: true,
        disabledAt: true,
        staffMembership: { select: { roleId: true, assignedById: true } },
      },
    });
    expect(users).toHaveLength(6);
    for (const user of users) {
      const roleId = user.staffMembership?.roleId ?? "";
      expect(user).toMatchObject({
        firstName: STAFF_TEST_PROFILES[roleId].firstName,
        lastName: STAFF_TEST_PROFILES[roleId].lastName,
        role: "CUSTOMER",
        passwordChangeRequired: false,
        disabledAt: null,
        staffMembership: { assignedById: null },
      });
    }
    const viewer = users.find((user) => user.email === "noor@shop.example");
    expect(await verifyPassword(viewerPassword, viewer?.passwordHash ?? null)).toBe(true);
    expect(await verifyPassword(PASSWORD, viewer?.passwordHash ?? null)).toBe(false);

    const events = await prisma.accessEvent.findMany({ where: { action: "seed.staff_seeded" } });
    expect(events).toHaveLength(6);
    expect(events.find((event) => event.targetEmail === "support@shop.example")).toMatchObject({
      outcome: "done",
      actorId: null,
      actorName: COMMAND_LINE_ACTOR_NAME,
      targetType: "user",
      targetId: users.find((user) => user.email === "support@shop.example")?.id,
      targetName: "Lan Tran",
      details: { roleId: "role-support", roleName: "Support", via: "command" },
    });

    const printed = log.join("\n");
    expect(printed).toMatch(/^ {2}Support +support@shop\.example +created$/m);
    expect(printed).toContain("a local SQLite database");
    for (const secret of [PASSWORD, viewerPassword]) expect(printed).not.toContain(secret);
    expect(JSON.stringify(events)).not.toContain(PASSWORD);
  });

  it("leaves existing accounts and edited presets as they are", { timeout: SCRIPT_TIMEOUT_MS }, async () => {
    await prisma.staffRole.update({ where: { id: "role-viewer" }, data: { name: "Read only", nameKey: "read only", permissions: ["orders.view"] } });
    const [users, events] = [await prisma.user.count(), await prisma.accessEvent.count()];
    const log: string[] = [];

    const report = await runSeedStaff([], scriptIo({ SEED_STAFF_PASSWORD: "a different passphrase", SEED_STAFF_VIEWER_EMAIL: "noor@shop.example" }, log));

    expect(new Set(report.accounts.map((account) => account.outcome))).toEqual(new Set(["exists"]));
    expect(await prisma.user.count()).toBe(users);
    expect(await prisma.accessEvent.count()).toBe(events);
    expect(await prisma.staffRole.findUnique({ where: { id: "role-viewer" }, select: { name: true, permissions: true } })).toEqual({
      name: "Read only",
      permissions: ["orders.view"],
    });
    const support = await prisma.user.findUniqueOrThrow({ where: { email: "support@shop.example" }, select: { passwordHash: true } });
    expect(await verifyPassword(PASSWORD, support.passwordHash)).toBe(true);
    expect(log.join("\n")).toMatch(/^ {2}Read only +noor@shop\.example +exists, left unchanged$/m);
  });

  it("restores a missing preset, unless another role took its name", { timeout: SCRIPT_TIMEOUT_MS }, async () => {
    for (const roleId of ["role-warehouse", "role-catalog"]) {
      await prisma.staffMember.deleteMany({ where: { roleId } });
      await prisma.staffRole.delete({ where: { id: roleId } });
    }
    await prisma.staffRole.create({ data: { name: "Catalog editor", nameKey: "catalog editor", permissions: [] } });
    const log: string[] = [];

    const report = await runSeedStaff(
      [],
      scriptIo(
        {
          SEED_STAFF_WAREHOUSE_EMAIL: "tomas@shop.example",
          SEED_STAFF_WAREHOUSE_PASSWORD: PASSWORD,
          SEED_STAFF_CATALOG_EMAIL: "ida@shop.example",
          SEED_STAFF_CATALOG_PASSWORD: PASSWORD,
        },
        log,
      ),
    );

    expect(report.restoredRoles).toEqual(["Warehouse"]);
    expect(report.blockedRoles).toEqual(["Catalog editor"]);
    expect(report.accounts.map(({ email, outcome }) => ({ email, outcome }))).toEqual([
      { email: "ida@shop.example", outcome: "role_missing" },
      { email: "tomas@shop.example", outcome: "created" },
    ]);
    expect(await prisma.user.findUnique({ where: { email: "ida@shop.example" } })).toBeNull();
    const tomas = await prisma.user.findUniqueOrThrow({ where: { email: "tomas@shop.example" }, select: { staffMembership: { select: { roleId: true } } } });
    expect(tomas.staffMembership?.roleId).toBe("role-warehouse");
    const restored = await prisma.accessEvent.findFirstOrThrow({ where: { action: "role.created", targetId: "role-warehouse" } });
    expect(restored).toMatchObject({ actorName: COMMAND_LINE_ACTOR_NAME, targetType: "role", targetName: "Warehouse", targetEmail: null });
    expect(log.join("\n")).toContain("Restored the missing preset roles: Warehouse.");
    expect(log.join("\n")).toContain("Left missing, because another role has the name: Catalog editor.");
  });

  it("writes to a remote database only with --remote, and then refuses the public demo passwords", { timeout: SCRIPT_TIMEOUT_MS }, async () => {
    // A hosted libSQL URL: remote, and the same dialect as the scratch file that stands in for it.
    const remote = { DATABASE_URL: "libsql://sotto-shop.turso.io", SEED_STAFF_SUPPORT_PASSWORD: PASSWORD };
    const neverConnects: ScriptIo = {
      ...scriptIo(remote),
      connect: () => {
        throw new Error("The script connected before its checks.");
      },
    };
    await expect(runSeedStaff([], neverConnects)).rejects.toThrow(/DATABASE_URL is not a local database.*--remote/);
    await expect(runSeedStaff(["--remote"], { ...neverConnects, env: { ...neverConnects.env, SEED_STAFF_PASSWORD: "sotto-staff-demo" } })).rejects.toThrow(
      /^SEED_STAFF_PASSWORD holds a public demo password, which --remote refuses/,
    );
    const log: string[] = [];
    const report = await runSeedStaff(["--remote"], scriptIo(remote, log));
    expect(report.accounts).toEqual([{ roleId: "role-support", roleName: "Support", email: "support@shop.example", outcome: "exists" }]);
    expect(log[0]).toContain("a remote SQLite database");
  });
});
