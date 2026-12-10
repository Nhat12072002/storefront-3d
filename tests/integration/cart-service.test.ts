import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { MAX_QUANTITY_PER_LINE } from "@/domain/inventory";
import { COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import {
  addCartLine,
  applyCartCoupon,
  getCart,
  mergeGuestCartIntoUser,
  removeCartCoupon,
  removeCartLine,
  setCartQuote,
  updateCartLine,
} from "@/server/cart";
import type { CartDTO } from "@/types/cart";

import { hasSeededDatabase } from "../setup/test-db";
import { createCommerceFixture, FIXTURE_PRICE, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";

function expectCart(result: Awaited<ReturnType<typeof addCartLine>>): CartDTO {
  if (!result.ok) throw new Error(`Expected success, got ${result.error.code}: ${result.error.message}`);
  return result.data;
}

describe.skipIf(!hasSeededDatabase)("cart service", () => {
  let fixture: CommerceFixture;

  beforeAll(async () => {
    fixture = await createCommerceFixture();
  });

  afterAll(async () => {
    await fixture.destroy();
  });

  it("gives a new visitor an empty cart without creating one", async () => {
    const jar = new CookieJar();
    const cart = await runInRequest(jar, () => getCart());
    expect(cart).toMatchObject({ id: null, lines: [], coupon: null });
    expect(cart.totals.grandTotal).toBe(0);
    expect(jar.has(COOKIE_NAMES.cart)).toBe(false);
  });

  it("creates the cart on the first add, sets the cookie and reads it back", async () => {
    const jar = new CookieJar();
    const variantId = fixture.products.plenty.variantIds[0];
    const added = expectCart(await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 2 })));
    expect(added.lines).toHaveLength(1);
    expect(added.lines[0]).toMatchObject({ variantId, quantity: 2, lineTotal: 2 * FIXTURE_PRICE, issues: [] });
    expect(jar.has(COOKIE_NAMES.cart)).toBe(true);

    const read = await runInRequest(jar, () => getCart());
    expect(read.id).toBe(added.id);
    expect(read.totals.subtotal).toBe(2 * FIXTURE_PRICE);
  });

  it("merges repeated adds into one line and caps it at the per-line limit", async () => {
    const jar = new CookieJar();
    const variantId = fixture.products.plenty.variantIds[0];
    await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 2 }));
    const result = await runInRequest(jar, () => addCartLine(null, { variantId, quantity: MAX_QUANTITY_PER_LINE }));
    const cart = expectCart(result);
    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]?.quantity).toBe(MAX_QUANTITY_PER_LINE);
    expect(result.ok && result.message).toContain(`up to ${MAX_QUANTITY_PER_LINE}`);
  });

  it("counts every add of the same item sent at the same moment", async () => {
    const jar = new CookieJar();
    const variantId = fixture.products.plenty.variantIds[0];
    expectCart(await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 })));

    // A double click or a second tab: each add read the line before any of the others wrote it.
    const adds = await Promise.all(
      Array.from({ length: 5 }, () => runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 }))),
    );
    for (const added of adds) expectCart(added);
    const cart = await runInRequest(jar, () => getCart());
    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]?.quantity).toBe(6);
  });

  it("lowers a quantity to the stock left and refuses a sold-out variant", async () => {
    const jar = new CookieJar();
    const scarce = await runInRequest(jar, () =>
      addCartLine(null, { variantId: fixture.products.scarce.variantIds[0], quantity: 3 }),
    );
    expect(expectCart(scarce).lines[0]?.quantity).toBe(1);
    expect(scarce.ok && scarce.message).toContain("Only 1");

    const soldOut = await runInRequest(jar, () =>
      addCartLine(null, { variantId: fixture.products.soldOut.variantIds[0], quantity: 1 }),
    );
    expect(soldOut).toMatchObject({ ok: false, error: { code: "OUT_OF_STOCK" } });
  });

  it("accepts backorders", async () => {
    const jar = new CookieJar();
    const result = await runInRequest(jar, () =>
      addCartLine(null, { variantId: fixture.products.backorder.variantIds[0], quantity: 2 }),
    );
    expect(expectCart(result).lines[0]).toMatchObject({ quantity: 2, stockStatus: "backorder", issues: [] });
  });

  it("only lets a visitor change their own lines, and quantity 0 removes a line", async () => {
    const owner = new CookieJar();
    const stranger = new CookieJar();
    const variantId = fixture.products.plenty.variantIds[1];
    const cart = expectCart(await runInRequest(owner, () => addCartLine(null, { variantId, quantity: 1 })));
    const lineId = cart.lines[0]?.id ?? "";

    const hijack = await runInRequest(stranger, () => updateCartLine(null, { lineId, quantity: 5 }));
    expect(hijack).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    await runInRequest(stranger, () => removeCartLine(null, { lineId }));
    expect((await runInRequest(owner, () => getCart())).lines).toHaveLength(1);

    const updated = expectCart(await runInRequest(owner, () => updateCartLine(null, { lineId, quantity: 3 })));
    expect(updated.lines[0]?.quantity).toBe(3);
    const emptied = expectCart(await runInRequest(owner, () => updateCartLine(null, { lineId, quantity: 0 })));
    expect(emptied.lines).toHaveLength(0);
  });

  it("applies, refuses and removes coupons", async () => {
    const jar = new CookieJar();
    const variantId = fixture.products.plenty.variantIds[0];
    await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 }));

    const code = fixture.coupons.tenPercent;
    const applied = expectCart(await runInRequest(jar, () => applyCartCoupon(null, { code })));
    expect(applied.coupon).toMatchObject({ code: fixture.coupons.tenPercent, discount: FIXTURE_PRICE / 10 });
    expect(applied.totals.discountTotal).toBe(FIXTURE_PRICE / 10);

    const expired = await runInRequest(jar, () => applyCartCoupon(null, { code: fixture.coupons.expired }));
    expect(expired).toMatchObject({ ok: false, error: { code: "COUPON_INVALID" } });
    const tooSmall = await runInRequest(jar, () => applyCartCoupon(null, { code: fixture.coupons.minimum500 }));
    expect(tooSmall).toMatchObject({ ok: false, error: { code: "COUPON_INVALID" } });
    const unknown = await runInRequest(jar, () => applyCartCoupon(null, { code: "NO-SUCH-CODE" }));
    expect(unknown).toMatchObject({ ok: false, error: { code: "COUPON_INVALID" } });

    const removed = expectCart(await runInRequest(jar, () => removeCartCoupon(null)));
    expect(removed.coupon).toBeNull();
    expect(removed.totals.discountTotal).toBe(0);
  });

  it("prices the chosen destination and replaces a method that does not deliver there", async () => {
    const jar = new CookieJar();
    await runInRequest(jar, () => addCartLine(null, { variantId: fixture.products.plenty.variantIds[0], quantity: 1 }));

    const nordic = await runInRequest(jar, () =>
      setCartQuote(null, { destination: { country: "DK" }, shippingMethodCode: fixture.shipping.nordic }),
    );
    if (!nordic.ok) throw new Error(nordic.error.message);
    expect(nordic.data.selectedShippingMethodCode).toBe(fixture.shipping.nordic);
    expect(nordic.data.totals).toMatchObject({ shippingTotal: 3_200, taxTotal: FIXTURE_PRICE / 4 });

    const replaced = await runInRequest(jar, () =>
      setCartQuote(null, {
        destination: { country: "AU", region: "NSW" },
        shippingMethodCode: fixture.shipping.nordic,
      }),
    );
    if (!replaced.ok) throw new Error(replaced.error.message);
    expect(replaced.data.selectedShippingMethodCode).not.toBe(fixture.shipping.nordic);
    expect(replaced.message).toContain("does not deliver to Australia");

    // The choice is remembered for this browser: the next cart read uses it.
    const read = await runInRequest(jar, () => getCart());
    expect(read.totals.taxTotal).toBe(FIXTURE_PRICE / 10);
  });

  it("never shows an account's cart to a signed-out visitor on the same browser", async () => {
    const user = await fixture.createCustomer("cart-privacy");
    const jar = new CookieJar();
    const variantId = fixture.products.plenty.variantIds[0];
    expectCart(await runInRequest(jar, () => addCartLine(user, { variantId, quantity: 1 })));

    const signedOut = await runInRequest(jar, () => getCart());
    expect(signedOut.id).toBeNull();
    expect(signedOut.lines).toHaveLength(0);
  });

  it("merges a guest cart into the account's cart on sign-in", async () => {
    const user = await fixture.createCustomer("cart-merge");
    const [graphite, sand] = fixture.products.plenty.variantIds;
    const accountJar = new CookieJar();
    expectCart(await runInRequest(accountJar, () => addCartLine(user, { variantId: graphite ?? "", quantity: 9 })));

    const guestJar = new CookieJar();
    await runInRequest(guestJar, () => addCartLine(null, { variantId: graphite ?? "", quantity: 3 }));
    await runInRequest(guestJar, () => addCartLine(null, { variantId: sand ?? "", quantity: 1 }));
    const guestCart = await runInRequest(guestJar, () => getCart());

    await runInRequest(guestJar, () => mergeGuestCartIntoUser(user.id));

    const merged = await db.cart.findUniqueOrThrow({
      where: { userId: user.id },
      select: { token: true, items: { select: { variantId: true, quantity: true } } },
    });
    const quantities = Object.fromEntries(merged.items.map((item) => [item.variantId, item.quantity]));
    expect(quantities).toEqual({ [graphite ?? ""]: MAX_QUANTITY_PER_LINE, [sand ?? ""]: 1 });
    expect(await db.cart.findUnique({ where: { id: guestCart.id ?? "" } })).toBeNull();
    expect(guestJar.get(COOKIE_NAMES.cart)?.value).toBe(merged.token);
  });
});
