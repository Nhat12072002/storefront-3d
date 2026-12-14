import { describe, expect, it } from "vitest";

import { OWNER_ROLE_ID } from "@/domain/access/presets";
import { hasShipped } from "@/domain/orders";
import { verifyPassword } from "@/lib/auth/password";

import { buildSeedDataset, type SeedDataset } from "../../prisma/seed-data/build/dataset";
import { STAFF_TEST_PROFILES } from "../../prisma/seed-data/people/accounts";
import { assertSafeToSeed, readSeedTarget } from "../../prisma/seed-data/support/client";
import { seedId } from "../../prisma/seed-data/support/ids";
import {
  STAFF_SEED_ROLES,
  assertNoPublicSeedPasswords,
  describeSignIns,
  readSeedLogins,
} from "../../prisma/seed-data/support/logins";
import { hashNewPassword, hashSeedPassword, lockedPasswordHash } from "../../prisma/seed-data/support/passwords";

/**
 * The seed dataset, built in memory without a database: determinism, the scenarios of
 * docs/CATALOG-PLAN.md, and a history that the shop's own rules could have produced.
 */
const NOW = new Date(Date.UTC(2026, 11, 8));
const ACCOUNTS = {
  admin: { email: "admin@sotto.example", passwordHash: lockedPasswordHash("admin@sotto.example") },
  customer: { email: "listener@sotto.example", passwordHash: lockedPasswordHash("listener@sotto.example") },
  staff: [],
};
/** One test account per preset below Owner, at the default addresses. */
const STAFF = STAFF_SEED_ROLES.map((role) => {
  const email = `${role.localPart}@sotto.example`;
  return { roleId: role.roleId, email, passwordHash: lockedPasswordHash(email) };
});
/** The variables of the seed's two required sign-ins, valid. */
const LOGIN_ENV = {
  SEED_ADMIN_EMAIL: "admin@sotto.example",
  SEED_ADMIN_PASSWORD: "sotto-admin-demo",
  SEED_CUSTOMER_EMAIL: "listener@sotto.example",
  SEED_CUSTOMER_PASSWORD: "sotto-listener-demo",
};
const PLAN_BEST_SELLERS = ["sotto-one", "sotto-bud", "nordhavn-b2", "calder-can"];
const BUILD_TIMEOUT_MS = 60_000;

const dataset = buildSeedDataset({ now: NOW, accounts: ACCOUNTS });

function env(values: Record<string, string>, nodeEnv: "development" | "production" | "test" = "test"): NodeJS.ProcessEnv {
  return { ...values, NODE_ENV: nodeEnv };
}

function productId(data: SeedDataset, slug: string): string {
  const product = data.products.find((row) => row.slug === slug);
  if (!product?.id) throw new Error(`No product ${slug}`);
  return product.id;
}

function stockOf(data: SeedDataset, slug: string, colorKey: string, option?: string) {
  const id = productId(data, slug);
  const variants = data.variants.filter(
    (row) => row.productId === id && row.colorKey === colorKey && (option === undefined || row.size === option || row.finish === option),
  );
  return variants.map((variant) => data.inventory.find((row) => row.variantId === variant.id));
}

function topSellers(data: SeedDataset): string[] {
  return [...data.products]
    .sort((a, b) => (b.salesCount ?? 0) - (a.salesCount ?? 0))
    .slice(0, 6)
    .map((row) => row.slug);
}

describe("seed dataset", () => {
  it("is identical when built twice on the same day", { timeout: BUILD_TIMEOUT_MS }, () => {
    const again = buildSeedDataset({ now: NOW, accounts: ACCOUNTS });
    expect(JSON.stringify(again)).toBe(JSON.stringify(dataset));
  });

  it("has the catalog of the plan", () => {
    expect(dataset.products).toHaveLength(26);
    expect(dataset.variants).toHaveLength(80);
    expect(dataset.images).toHaveLength(184);
    expect(dataset.inventory).toHaveLength(80);
    expect(new Set(dataset.variants.map((row) => row.sku)).size).toBe(80);
  });

  it("covers every stock scenario of the plan", () => {
    const low = (row: { quantity?: number; lowStockThreshold?: number } | undefined) =>
      row !== undefined && (row.quantity ?? 0) > 0 && (row.quantity ?? 0) <= (row.lowStockThreshold ?? 5);
    expect([...stockOf(dataset, "okuri-kumo", "walnut"), ...stockOf(dataset, "okuri-kumo", "ebony")].every(low)).toBe(true);
    expect(stockOf(dataset, "okuri-hikari", "champagne").every(low)).toBe(true);
    expect(stockOf(dataset, "sotto-one", "sand", "Fabric pads").every(low)).toBe(true);
    const hookId = productId(dataset, "halde-hook");
    const hookVariants = dataset.variants.filter((row) => row.productId === hookId).map((row) => row.id);
    expect(dataset.inventory.filter((row) => hookVariants.includes(row.variantId)).every((row) => row.quantity === 0)).toBe(true);
    expect(stockOf(dataset, "calder-drift", "clay")[0]?.quantity).toBe(0);
    expect(stockOf(dataset, "nordhavn-b2", "white", "6.5 in")[0]?.quantity).toBe(0);
    expect(stockOf(dataset, "okuri-ttd", "silver")[0]).toMatchObject({ quantity: 0, allowBackorder: true });
  });

  it("prices every order consistently and keeps one payment that mirrors it", () => {
    for (const order of dataset.orders) {
      const items = dataset.orderItems.filter((row) => row.orderId === order.id);
      expect(order.subtotal).toBe(items.reduce((sum, row) => sum + row.lineTotal, 0));
      expect(order.grandTotal).toBe(order.subtotal - (order.discountTotal ?? 0) + order.shippingTotal + order.taxTotal);
      const payments = dataset.payments.filter((row) => row.orderId === order.id);
      expect(payments).toHaveLength(1);
      expect(payments[0]).toMatchObject({ amount: order.grandTotal, status: order.paymentStatus, provider: "DEMO" });
    }
  });

  it("writes timelines that start at placement and never reach past the moment of seeding", () => {
    for (const order of dataset.orders) {
      const events = dataset.orderEvents.filter((row) => row.orderId === order.id);
      expect(events[0]).toMatchObject({ type: "created", message: "Order placed", toStatus: "PENDING" });
      const times = events.map((row) => new Date(row.createdAt ?? 0).getTime());
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(Math.max(...times)).toBeLessThanOrEqual(NOW.getTime());
      const lastStatus = events.filter((row) => row.type === "status_changed").at(-1)?.toStatus ?? "PENDING";
      expect(lastStatus).toBe(order.status);
    }
  });

  it("spreads orders over the state machine", () => {
    const statuses = new Set(dataset.orders.map((row) => row.status));
    expect([...statuses].sort()).toEqual(["CANCELLED", "DELIVERED", "PAID", "PENDING", "PROCESSING", "REFUNDED", "SHIPPED"]);
    const delivered = dataset.orders.filter((row) => row.status === "DELIVERED").length;
    expect(delivered / dataset.orders.length).toBeGreaterThan(0.7);
    expect(dataset.payments.some((row) => row.status === "FAILED" && row.failureReason)).toBe(true);
  });

  it("gives the demo customer orders in different states and saved addresses", () => {
    const customer = dataset.users.find((row) => row.email === ACCOUNTS.customer.email);
    const orders = dataset.orders.filter((row) => row.userId === customer?.id);
    expect(orders.map((row) => row.status)).toEqual(["DELIVERED", "CANCELLED", "SHIPPED", "PAID"]);
    const addresses = dataset.addresses.filter((row) => row.userId === customer?.id);
    expect(addresses).toHaveLength(2);
    expect(addresses.filter((row) => row.isDefaultShipping)).toHaveLength(1);
    expect(dataset.users.find((row) => row.email === ACCOUNTS.admin.email)?.role).toBe("ADMIN");
  });

  it("makes the admin the one staff account, an Owner since the account was made", () => {
    const admin = dataset.users.find((row) => row.email === ACCOUNTS.admin.email);
    expect(dataset.staffMembers).toEqual([
      { userId: admin?.id, roleId: OWNER_ROLE_ID, assignedAt: admin?.createdAt, assignedById: null },
    ]);
    expect(dataset.users.filter((row) => row.role === "ADMIN").map((row) => row.email)).toEqual([ACCOUNTS.admin.email]);
    expect(dataset.users.every((row) => row.passwordChangeRequired === false)).toBe(true);
  });

  it("appends a staff test account per configured preset, after the customers and holding its preset", { timeout: BUILD_TIMEOUT_MS }, () => {
    const withStaff = buildSeedDataset({ now: NOW, accounts: { ...ACCOUNTS, staff: STAFF } });
    expect(withStaff.users.slice(0, dataset.users.length)).toEqual(dataset.users);
    const staffRows = withStaff.users.slice(dataset.users.length);
    expect(staffRows.map((row) => row.email)).toEqual(STAFF.map((staff) => staff.email));
    for (const [index, row] of staffRows.entries()) {
      const profile = STAFF_TEST_PROFILES[STAFF[index].roleId];
      expect(row).toMatchObject({
        id: seedId("user", STAFF[index].email),
        firstName: profile.firstName,
        lastName: profile.lastName,
        role: "CUSTOMER",
        passwordChangeRequired: false,
        marketingOptIn: false,
        passwordHash: STAFF[index].passwordHash,
      });
    }
    expect(withStaff.staffMembers).toEqual([
      ...dataset.staffMembers,
      ...staffRows.map((row, index) => ({ userId: row.id, roleId: STAFF[index].roleId, assignedAt: row.createdAt, assignedById: null })),
    ]);
    // Staff draw nothing from the random streams: every other table is the same as without them.
    for (const table of Object.keys(dataset) as Array<keyof SeedDataset>) {
      if (table === "users" || table === "staffMembers") continue;
      expect(JSON.stringify(withStaff[table]), table).toBe(JSON.stringify(dataset[table]));
    }
  });

  it("reserves the staff addresses, so no generated person is given one", { timeout: BUILD_TIMEOUT_MS }, () => {
    const customerEmail = dataset.users[5].email;
    const clash = buildSeedDataset({
      now: NOW,
      accounts: { ...ACCOUNTS, staff: [{ roleId: "role-viewer", email: customerEmail, passwordHash: lockedPasswordHash(customerEmail) }] },
    });
    const emails = clash.users.map((row) => row.email);
    expect(new Set(emails).size).toBe(emails.length);
    expect(emails.filter((email) => email === customerEmail)).toHaveLength(1);
    expect(clash.users.at(-1)).toMatchObject({ email: customerEmail, firstName: "Noor" });
    expect(clash.newsletterSubscribers.some((row) => row.email === customerEmail)).toBe(false);
  });

  it("counts coupon redemptions from the orders, with MAXEDOUT used up", () => {
    for (const coupon of dataset.coupons) {
      const used = dataset.orders.filter((row) => row.couponId === coupon.id && row.status !== "CANCELLED").length;
      expect(coupon.usageCount).toBe(used);
    }
    expect(dataset.coupons.find((row) => row.code === "MAXEDOUT")).toMatchObject({ usageLimit: 1, usageCount: 1 });
    const june = dataset.orders.filter((row) => row.couponCode === "EXPIRED15");
    expect(june.every((row) => new Date(row.placedAt ?? 0).toISOString().startsWith("2026-06"))).toBe(true);
  });

  it("counts units sold the way the order service does", () => {
    const sold = new Map<string, number>();
    for (const order of dataset.orders) {
      const endedEarly = (order.status === "CANCELLED" || order.status === "REFUNDED") && !hasShipped(order.fulfillmentStatus ?? "UNFULFILLED");
      if (endedEarly) continue;
      for (const item of dataset.orderItems.filter((row) => row.orderId === order.id)) {
        sold.set(item.productId ?? "", (sold.get(item.productId ?? "") ?? 0) + item.quantity);
      }
    }
    for (const product of dataset.products) expect(product.salesCount).toBe(sold.get(product.id ?? "") ?? 0);
    expect(topSellers(dataset)).toEqual(expect.arrayContaining(PLAN_BEST_SELLERS));
  });

  it("keeps the plan's best sellers in the top six whatever the day of seeding", { timeout: BUILD_TIMEOUT_MS }, () => {
    for (const daysLater of [45, 120, 200, 280, 330]) {
      const later = buildSeedDataset({ now: new Date(NOW.getTime() + daysLater * 86_400_000), accounts: ACCOUNTS });
      expect(topSellers(later)).toEqual(expect.arrayContaining(PLAN_BEST_SELLERS));
    }
  });

  it("only publishes verified reviews from customers whose order was delivered", () => {
    expect(new Set(dataset.reviews.map((row) => `${row.productId}:${row.userId}`)).size).toBe(dataset.reviews.length);
    for (const review of dataset.reviews) {
      const delivered = dataset.orders.some(
        (order) =>
          order.userId === review.userId &&
          order.deliveredAt &&
          new Date(order.deliveredAt) <= new Date(review.createdAt ?? 0) &&
          dataset.orderItems.some((item) => item.orderId === order.id && item.productId === review.productId),
      );
      expect(delivered).toBe(true);
      expect(review.isVerifiedPurchase).toBe(true);
    }
    expect(dataset.reviews.filter((row) => row.status === "PENDING")).toHaveLength(3);
    for (const product of dataset.products) {
      const published = dataset.reviews.filter((row) => row.productId === product.id && row.status === "PUBLISHED");
      expect(product.ratingCount).toBe(published.length);
      const average = published.length ? published.reduce((sum, row) => sum + row.rating, 0) / published.length : 0;
      expect(product.ratingAverage).toBeCloseTo(average, 2);
    }
  });

  it("fills the mailing list and the contact inbox", () => {
    expect(dataset.newsletterSubscribers).toHaveLength(80);
    expect(new Set(dataset.newsletterSubscribers.map((row) => row.email)).size).toBe(80);
    expect(new Set(dataset.contactMessages.map((row) => row.status))).toEqual(new Set(["NEW", "READ", "ARCHIVED"]));
  });
});

describe("seed accounts and safety", () => {
  it("hashes the SEED_* passwords so sign-in accepts them, and locks generated customers", { timeout: BUILD_TIMEOUT_MS }, async () => {
    const hash = await hashSeedPassword("a long demo passphrase", "listener@sotto.example");
    expect(await verifyPassword("a long demo passphrase", hash)).toBe(true);
    expect(await verifyPassword("something else", hash)).toBe(false);
    const generated = dataset.users.find((row) => row.role === "CUSTOMER" && row.email !== ACCOUNTS.customer.email);
    expect(await verifyPassword("", generated?.passwordHash ?? null)).toBe(false);
  });

  it("names missing variables without printing any value", () => {
    expect(() => readSeedLogins(env({ SEED_ADMIN_EMAIL: "admin@sotto.example", SEED_ADMIN_PASSWORD: "hunter22" }))).toThrow(
      /SEED_CUSTOMER_EMAIL, SEED_CUSTOMER_PASSWORD/,
    );
    try {
      readSeedLogins(
        env({ SEED_ADMIN_EMAIL: "x", SEED_ADMIN_PASSWORD: "hunter22", SEED_CUSTOMER_EMAIL: "y@z.example", SEED_CUSTOMER_PASSWORD: "p" }),
      );
    } catch (error) {
      expect(String(error)).not.toContain("hunter22");
    }
  });

  it("refuses production and remote databases unless forced", async () => {
    const noStaffActions = async () => 0;
    await expect(assertSafeToSeed(readSeedTarget(env({ DATABASE_URL: "file:./dev.db" }, "production")), noStaffActions)).rejects.toThrow(
      /production/,
    );
    await expect(assertSafeToSeed(readSeedTarget(env({ DATABASE_URL: "libsql://demo.example" })), noStaffActions)).rejects.toThrow(/local/);
    await expect(
      assertSafeToSeed(readSeedTarget(env({ DATABASE_URL: "libsql://demo.example", SEED_FORCE: "1" })), noStaffActions),
    ).resolves.toBeUndefined();
  });

  // A .env copied from .env.example holds the demo passwords: forced onto a hosted database, the seed
  // would hand them to an Owner, an Admin and every role below.
  it("refuses the public demo passwords on a database that is not local, naming the variables only", () => {
    const remote = readSeedTarget(env({ DATABASE_URL: "postgresql://sotto@db.example.com:5432/sotto", SEED_FORCE: "1" }));
    const local = readSeedTarget(env({ DATABASE_URL: "file:./dev.db" }));
    const demo = readSeedLogins(env({ ...LOGIN_ENV, SEED_STAFF_PASSWORD: "sotto-staff-demo" }));
    expect(() => assertNoPublicSeedPasswords(local, demo)).not.toThrow();
    expect(() => assertNoPublicSeedPasswords(remote, demo)).toThrow(
      /^SEED_ADMIN_PASSWORD, SEED_CUSTOMER_PASSWORD, SEED_STAFF_PASSWORD hold a public demo password/,
    );

    const strong = { SEED_ADMIN_PASSWORD: "a strong admin passphrase", SEED_CUSTOMER_PASSWORD: "a strong customer passphrase" };
    const oneStaff = readSeedLogins(env({ ...LOGIN_ENV, ...strong, SEED_STAFF_VIEWER_PASSWORD: "sotto-admin-demo" }));
    let thrown: unknown = null;
    try {
      assertNoPublicSeedPasswords(remote, oneStaff);
    } catch (error) {
      thrown = error;
    }
    expect(String(thrown)).toMatch(/SEED_STAFF_VIEWER_PASSWORD holds a public demo password/);
    expect(String(thrown)).not.toContain("sotto-admin-demo");
    expect(() => assertNoPublicSeedPasswords(remote, readSeedLogins(env({ ...LOGIN_ENV, ...strong })))).not.toThrow();
  });

  it("refuses a forced remote database where staff have acted, unless SEED_WIPE_STAFF=1", async () => {
    const remote = { DATABASE_URL: "postgresql://sotto@db.example.com:5432/sotto", SEED_FORCE: "1" };
    const threeActions = async () => 3;
    await expect(assertSafeToSeed(readSeedTarget(env(remote)), threeActions)).rejects.toThrow(/SEED_WIPE_STAFF=1/);
    await expect(assertSafeToSeed(readSeedTarget(env({ ...remote, SEED_WIPE_STAFF: "1" })), threeActions)).resolves.toBeUndefined();
    // A local database is the developer's own: it is not even asked.
    const neverAsked = async (): Promise<number> => {
      throw new Error("A local target counted the staff actions.");
    };
    await expect(assertSafeToSeed(readSeedTarget(env({ DATABASE_URL: "file:./dev.db" })), neverAsked)).resolves.toBeUndefined();
    await expect(
      assertSafeToSeed(readSeedTarget(env({ DATABASE_URL: "postgresql://sotto@localhost:5432/sotto" })), neverAsked),
    ).resolves.toBeUndefined();
  });
});

describe("staff test account variables", () => {
  const PASSWORD = "a long staff passphrase";

  it("gives every preset below Owner an account at the admin's domain from SEED_STAFF_PASSWORD", () => {
    const logins = readSeedLogins(env({ ...LOGIN_ENV, SEED_STAFF_PASSWORD: PASSWORD }));
    expect(logins.staff.map(({ roleId, roleName, email, passwordVariable }) => ({ roleId, roleName, email, passwordVariable }))).toEqual([
      { roleId: "role-admin", roleName: "Admin", email: "staff-admin@sotto.example", passwordVariable: "SEED_STAFF_PASSWORD" },
      { roleId: "role-manager", roleName: "Manager", email: "manager@sotto.example", passwordVariable: "SEED_STAFF_PASSWORD" },
      { roleId: "role-catalog", roleName: "Catalog editor", email: "catalog@sotto.example", passwordVariable: "SEED_STAFF_PASSWORD" },
      { roleId: "role-warehouse", roleName: "Warehouse", email: "warehouse@sotto.example", passwordVariable: "SEED_STAFF_PASSWORD" },
      { roleId: "role-support", roleName: "Support", email: "support@sotto.example", passwordVariable: "SEED_STAFF_PASSWORD" },
      { roleId: "role-viewer", roleName: "Viewer", email: "viewer@sotto.example", passwordVariable: "SEED_STAFF_PASSWORD" },
    ]);
    expect(logins.staff.every((login) => login.password === PASSWORD)).toBe(true);
  });

  it("skips presets without a password and takes per-role overrides", () => {
    const logins = readSeedLogins(
      env({
        ...LOGIN_ENV,
        SEED_STAFF_SUPPORT_EMAIL: " Lan.Tran@Shop.Example ",
        SEED_STAFF_SUPPORT_PASSWORD: "support's own password",
        SEED_STAFF_VIEWER_PASSWORD: "viewer's own password",
      }),
    );
    expect(logins.staff.map(({ roleId, email, password, passwordVariable }) => ({ roleId, email, password, passwordVariable }))).toEqual([
      { roleId: "role-support", email: "lan.tran@shop.example", password: "support's own password", passwordVariable: "SEED_STAFF_SUPPORT_PASSWORD" },
      { roleId: "role-viewer", email: "viewer@sotto.example", password: "viewer's own password", passwordVariable: "SEED_STAFF_VIEWER_PASSWORD" },
    ]);
    expect(readSeedLogins(env(LOGIN_ENV)).staff).toEqual([]);
  });

  it("names only the variables when an address has no password, a password is short or an address repeats", () => {
    const failures: Array<[Record<string, string>, RegExp]> = [
      [{ SEED_STAFF_MANAGER_EMAIL: "jonas@shop.example" }, /^SEED_STAFF_MANAGER_EMAIL is set but neither SEED_STAFF_MANAGER_PASSWORD nor SEED_STAFF_PASSWORD is/],
      [{ SEED_STAFF_PASSWORD: "short-pw1" }, /^SEED_STAFF_PASSWORD must be at least 10 characters long\.$/],
      [{ SEED_STAFF_PASSWORD: PASSWORD, SEED_STAFF_VIEWER_PASSWORD: "short-pw2" }, /^SEED_STAFF_VIEWER_PASSWORD must be at least 10/],
      [{ SEED_STAFF_PASSWORD: PASSWORD, SEED_STAFF_ADMIN_EMAIL: "not an address" }, /^SEED_STAFF_ADMIN_EMAIL is not a valid email address\.$/],
      [{ SEED_STAFF_PASSWORD: PASSWORD, SEED_STAFF_SUPPORT_EMAIL: "listener@sotto.example" }, /^SEED_CUSTOMER_EMAIL and SEED_STAFF_SUPPORT_EMAIL give the same address/],
      [{ SEED_STAFF_PASSWORD: PASSWORD, SEED_STAFF_ADMIN_EMAIL: "viewer@sotto.example" }, /^SEED_STAFF_ADMIN_EMAIL and the default address of SEED_STAFF_VIEWER_EMAIL/],
    ];
    for (const [values, message] of failures) {
      let thrown: unknown = null;
      try {
        readSeedLogins(env({ ...LOGIN_ENV, ...values }));
      } catch (error) {
        thrown = error;
      }
      expect(thrown, JSON.stringify(Object.keys(values))).toBeInstanceOf(Error);
      expect(String((thrown as Error).message)).toMatch(message);
      for (const value of Object.values(values)) expect((thrown as Error).message).not.toContain(value);
    }
  });

  it("prints roles and addresses, says what to set for a skipped preset, and never prints a password", () => {
    const lines = describeSignIns(readSeedLogins(env({ ...LOGIN_ENV, SEED_STAFF_ADMIN_PASSWORD: PASSWORD })));
    expect(lines).toHaveLength(2 + STAFF_SEED_ROLES.length);
    expect(lines.slice(0, 3)).toEqual([
      { role: "Owner", text: "admin@sotto.example" },
      { role: "Customer", text: "listener@sotto.example" },
      { role: "Admin", text: "staff-admin@sotto.example" },
    ]);
    expect(lines.find((line) => line.role === "Support")).toEqual({
      role: "Support",
      text: "skipped (set SEED_STAFF_PASSWORD or SEED_STAFF_SUPPORT_PASSWORD)",
    });
    const printed = JSON.stringify(lines);
    for (const secret of [PASSWORD, LOGIN_ENV.SEED_ADMIN_PASSWORD, LOGIN_ENV.SEED_CUSTOMER_PASSWORD]) expect(printed).not.toContain(secret);
  });

  it("hashes a script's new password with a random salt the app accepts", { timeout: BUILD_TIMEOUT_MS }, async () => {
    const [first, second] = [await hashNewPassword(PASSWORD), await hashNewPassword(PASSWORD)];
    expect(first).not.toBe(second);
    expect(first.startsWith("$2b$12$")).toBe(true);
    expect(await verifyPassword(PASSWORD, first)).toBe(true);
  });
});
