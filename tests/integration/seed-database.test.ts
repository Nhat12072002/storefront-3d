import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { OWNER_ROLE_ID, PRESET_ROLES, PRESET_ROLE_IDS } from "@/domain/access/presets";
import type { PrismaClient } from "@/generated/prisma/client";
import { databaseProvider, db } from "@/lib/db";

import { buildSeedDataset } from "../../prisma/seed-data/build/dataset";
import { lockedPasswordHash } from "../../prisma/seed-data/support/passwords";
import { replaceDatabase } from "../../prisma/seed-data/support/write";
import { hasSeededDatabase } from "../setup/test-db";
import { migrationNames } from "../support/migrations";

import { createScratchSqlite, type ScratchSqlite } from "./support/scratch-sqlite";

/**
 * The seeded database itself (prisma/test.db is a copy of the seeded dev database). Other suites add
 * carts and orders to the same file, so these checks only rely on what they leave alone.
 */
const isSeeded = hasSeededDatabase && (await db.product.count()) === 26;

describe.runIf(isSeeded)("seeded database", () => {
  it("holds the catalog of the plan", async () => {
    expect(await db.productVariant.count()).toBe(80);
    expect(await db.productImage.count()).toBe(184);
    expect(await db.inventory.count()).toBe(80);
    const codes = await db.coupon.findMany({ select: { code: true }, orderBy: { code: "asc" } });
    expect(codes.map((row) => row.code)).toEqual(["EXPIRED15", "FIFTYOFF", "FREESHIP", "MAXEDOUT", "WELCOME10", "WINTER20"]);
    expect(await db.coupon.findUnique({ where: { code: "MAXEDOUT" } })).toMatchObject({ usageLimit: 1, usageCount: 1 });
    expect(await db.shippingMethod.count()).toBe(3);
  });

  it("has one administrator and a demo customer with a history to explore", async () => {
    expect(await db.user.count({ where: { role: "ADMIN" } })).toBe(1);
    const demo = await db.user.findFirstOrThrow({
      where: { addresses: { some: { company: "Kjeldsen Sound Design" } } },
      select: { role: true, addresses: { select: { isDefaultShipping: true } }, orders: { select: { status: true } } },
    });
    expect(demo.role).toBe("CUSTOMER");
    expect(demo.addresses).toHaveLength(2);
    expect(demo.orders.length).toBeGreaterThanOrEqual(3);
    expect(new Set(demo.orders.map((order) => order.status)).size).toBeGreaterThanOrEqual(3);
  });

  it("makes the administrator the Owner, among every preset role", async () => {
    const admins = await db.user.findMany({ where: { role: "ADMIN" }, select: { staffMembership: { select: { roleId: true } } } });
    expect(admins).toEqual([{ staffMembership: { roleId: OWNER_ROLE_ID } }]);
    const presets = await db.staffRole.findMany({ where: { id: { in: [...PRESET_ROLE_IDS] } }, select: { id: true } });
    expect(presets.map((role) => role.id).sort()).toEqual([...PRESET_ROLE_IDS].sort());
  });

  it("stores ratings that match the published reviews", async () => {
    const products = await db.product.findMany({ select: { id: true, ratingAverage: true, ratingCount: true } });
    for (const product of products) {
      const published = await db.review.aggregate({
        where: { productId: product.id, status: "PUBLISHED" },
        _avg: { rating: true },
        _count: { _all: true },
      });
      expect(published._count._all).toBe(product.ratingCount);
      expect(product.ratingAverage).toBeCloseTo(published._avg.rating ?? 0, 2);
    }
  });

  it("gives every product search text that names its brand", async () => {
    const products = await db.product.findMany({ select: { searchText: true, brand: { select: { name: true } } } });
    for (const product of products) expect(product.searchText).toContain(product.brand.name.toLowerCase());
  });
});

/**
 * The seed on a database every migration built, as `npm run db:seed` meets it after staff have
 * worked: it resets the presets from code, drops custom roles, writes the Owner's membership again and
 * leaves the audit trail alone (its triggers would refuse otherwise). A scratch SQLite file, since the
 * seed replaces every row; the PostgreSQL test run seeds its database the same way in global-setup.
 */
describe.runIf(databaseProvider === "sqlite")("the seed on a migrated database", () => {
  const SEED_TIMEOUT_MS = 60_000;
  const accounts = {
    admin: { email: "admin@sotto.example", passwordHash: lockedPasswordHash("admin@sotto.example") },
    customer: { email: "listener@sotto.example", passwordHash: lockedPasswordHash("listener@sotto.example") },
  };
  let scratch: ScratchSqlite;
  let prisma: PrismaClient;

  beforeAll(async () => {
    scratch = createScratchSqlite("seed");
    await scratch.migrate(migrationNames("sqlite"));
    prisma = scratch.prisma();
  });

  afterAll(async () => {
    await scratch?.close();
  });

  it("resets the presets, drops custom roles and keeps the audit trail", { timeout: SEED_TIMEOUT_MS }, async () => {
    const dataset = buildSeedDataset({ now: new Date(Date.UTC(2026, 11, 8)), accounts });
    await replaceDatabase(prisma, dataset);
    const [owner] = dataset.staffMembers;

    // What staff may do between two seeds: rename a preset into the name another one gives up,
    // create a role and hand it out, and leave a record of it.
    await prisma.staffRole.update({ where: { id: "role-manager" }, data: { name: "Shop lead", nameKey: "shop lead" } });
    await prisma.staffRole.update({ where: { id: "role-support" }, data: { name: "Manager", nameKey: "manager", permissions: [] } });
    await prisma.staffRole.create({ data: { id: "night-shift", name: "Night shift", nameKey: "night shift", permissions: ["orders.view"] } });
    await prisma.staffMember.update({ where: { userId: owner.userId }, data: { roleId: "night-shift" } });
    await prisma.accessEvent.create({
      data: {
        action: "role.created",
        outcome: "done",
        actorName: "Freja Holm",
        targetType: "role",
        targetId: "night-shift",
        targetName: "Night shift",
        details: { permissions: ["orders.view"], fromRoleId: null },
      },
    });
    const versions = new Map((await prisma.staffRole.findMany()).map((role) => [role.id, role.version]));

    await replaceDatabase(prisma, dataset);

    const roles = await prisma.staffRole.findMany({ orderBy: { id: "asc" } });
    expect(roles.map(({ id, name, nameKey, description, permissions }) => ({ id, name, nameKey, description, permissions }))).toEqual(
      PRESET_ROLES.map(({ id, name, nameKey, description, permissions }) => ({ id, name, nameKey, description, permissions }))
        .sort((a, b) => (a.id < b.id ? -1 : 1)),
    );
    for (const role of roles) expect(role.version).toBe((versions.get(role.id) ?? 0) + 1);
    expect(await prisma.staffMember.findMany({ select: { userId: true, roleId: true } })).toEqual([
      { userId: owner.userId, roleId: OWNER_ROLE_ID },
    ]);
    expect(await prisma.accessEvent.count()).toBe(1);
  });
});
