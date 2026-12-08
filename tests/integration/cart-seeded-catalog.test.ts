import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { db } from "@/lib/db";
import { addCartLine, applyCartCoupon, setCartQuote } from "@/server/cart";

import { hasSeededDatabase } from "../setup/test-db";
import { CookieJar, runInRequest } from "./support/request-context";

/**
 * The cart against the seeded catalog, coupons and shipping methods of docs/CATALOG-PLAN.md. Skipped
 * until `npm run db:setup` has seeded prisma/dev.db (the suite reads, and only adds to guest carts).
 */
const SEEDED_SLUGS = ["sotto-one", "halde-hook", "okuri-ttd"];
const isCatalogSeeded =
  hasSeededDatabase && (await db.product.count({ where: { slug: { in: SEEDED_SLUGS } } })) === SEEDED_SLUGS.length;

async function variantOf(productSlug: string, colorKey?: string): Promise<string> {
  const variant = await db.productVariant.findFirstOrThrow({
    where: { product: { slug: productSlug }, ...(colorKey ? { colorKey } : {}) },
    orderBy: { position: "asc" },
    select: { id: true },
  });
  return variant.id;
}

describe.runIf(isCatalogSeeded)("cart with the seeded catalog", () => {
  it("refuses the Halde Desk Hook, which is out of stock in every colour", async () => {
    const jar = new CookieJar();
    const variantIds = await db.productVariant.findMany({
      where: { product: { slug: "halde-hook" } },
      select: { id: true },
    });
    for (const { id } of variantIds) {
      const result = await runInRequest(jar, () => addCartLine(null, { variantId: id, quantity: 1 }));
      expect(result).toMatchObject({ ok: false, error: { code: "OUT_OF_STOCK" } });
    }
  });

  it("takes the Okuri TT-D in silver on backorder", async () => {
    const jar = new CookieJar();
    const variantId = await variantOf("okuri-ttd", "silver");
    const result = await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 }));
    if (!result.ok) throw new Error(result.error.message);
    expect(result.data.lines[0]).toMatchObject({ stockStatus: "backorder", quantity: 1 });
  });

  it("refuses EXPIRED15 and MAXEDOUT, applies WINTER20 to a Sotto One", async () => {
    const jar = new CookieJar();
    const variantId = await variantOf("sotto-one", "graphite");
    const added = await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 }));
    if (!added.ok) throw new Error(added.error.message);

    for (const code of ["EXPIRED15", "MAXEDOUT"]) {
      const result = await runInRequest(jar, () => applyCartCoupon(null, { code }));
      expect(result).toMatchObject({ ok: false, error: { code: "COUPON_INVALID" } });
    }
    const winter = await runInRequest(jar, () => applyCartCoupon(null, { code: "winter20" }));
    if (!winter.ok) throw new Error(winter.error.message);
    expect(winter.data.coupon?.code).toBe("WINTER20");
    expect(winter.data.totals.discountTotal).toBe(Math.round(winter.data.totals.subtotal * 0.2));
  });

  it("offers next-day delivery to Denmark but not to Australia", async () => {
    const jar = new CookieJar();
    const variantId = await variantOf("sotto-one");
    await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 }));

    const denmark = await runInRequest(jar, () =>
      setCartQuote(null, { destination: { country: "DK" }, shippingMethodCode: "next-day" }),
    );
    if (!denmark.ok) throw new Error(denmark.error.message);
    expect(denmark.data.selectedShippingMethodCode).toBe("next-day");

    const australia = await runInRequest(jar, () =>
      setCartQuote(null, { destination: { country: "AU", region: "VIC" }, shippingMethodCode: "next-day" }),
    );
    if (!australia.ok) throw new Error(australia.error.message);
    expect(australia.data.shippingMethods.map((method) => method.code)).not.toContain("next-day");
    expect(australia.message).toContain("does not deliver to Australia");
  });
});
