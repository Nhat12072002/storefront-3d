import { describe, expect, it } from "vitest";

import { OWNER_ROLE_ID } from "@/domain/access/presets";
import { hasShipped } from "@/domain/orders";
import { verifyPassword } from "@/lib/auth/password";

import { buildSeedDataset, type SeedDataset } from "../../prisma/seed-data/build/dataset";
import { assertSafeToSeed, readSeedTarget } from "../../prisma/seed-data/support/client";
import { readSeedLogins } from "../../prisma/seed-data/support/logins";
import { hashSeedPassword, lockedPasswordHash } from "../../prisma/seed-data/support/passwords";

/**
 * The seed dataset, built in memory without a database: determinism, the scenarios of
 * docs/CATALOG-PLAN.md, and a history that the shop's own rules could have produced.
 */
const NOW = new Date(Date.UTC(2026, 11, 8));
const ACCOUNTS = {
  admin: { email: "admin@sotto.example", passwordHash: lockedPasswordHash("admin@sotto.example") },
  customer: { email: "listener@sotto.example", passwordHash: lockedPasswordHash("listener@sotto.example") },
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

  it("refuses production and remote databases unless forced", () => {
    expect(() => assertSafeToSeed(readSeedTarget(env({ DATABASE_URL: "file:./dev.db" }, "production")))).toThrow(/production/);
    expect(() => assertSafeToSeed(readSeedTarget(env({ DATABASE_URL: "libsql://demo.example" })))).toThrow(/local/);
    expect(() => assertSafeToSeed(readSeedTarget(env({ DATABASE_URL: "libsql://demo.example", SEED_FORCE: "1" })))).not.toThrow();
  });
});
