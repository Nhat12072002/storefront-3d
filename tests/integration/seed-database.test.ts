import { describe, expect, it } from "vitest";

import { db } from "@/lib/db";

import { hasSeededDatabase } from "../setup/test-db";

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
