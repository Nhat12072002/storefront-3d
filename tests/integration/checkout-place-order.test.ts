import { randomBytes } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { sendEmail } = vi.hoisted(() => ({
  sendEmail: vi.fn<(message: { to: string; subject: string }) => Promise<void>>(async () => {}),
}));

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sendEmail,
}));

import type { Prisma } from "@/generated/prisma/client";
import { hashToken } from "@/lib/auth/tokens";
import { COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import { storedProductImagePath } from "@/lib/product-images";
import { endCustomerSession } from "@/server/account";
import { addCartLine, applyCartCoupon, getCart } from "@/server/cart";
import { CART_QUOTE_COOKIE } from "@/server/cart/quote-selection";
import { getPlacedOrder, ORDER_CONFIRMATION_COOKIE, placeOrder } from "@/server/checkout";

import { hasSeededDatabase } from "../setup/test-db";
import { checkoutInput, createCommerceFixture, FIXTURE_PRICE, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";

/** Denmark: free ground shipping above $150 and 25% VAT on one $200 item. */
const ONE_ITEM_TOTAL = FIXTURE_PRICE + FIXTURE_PRICE / 4;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Sign `userId` in on the browser `jar`: a session row and its cookie. Returns the token. */
async function signIn(jar: CookieJar, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + DAY_MS), lastSeenAt: new Date() },
  });
  jar.set(COOKIE_NAMES.session, token);
  return token;
}

async function guestWithItem(variantId: string, quantity = 1): Promise<CookieJar> {
  const jar = new CookieJar();
  const added = await runInRequest(jar, () => addCartLine(null, { variantId, quantity }));
  if (!added.ok) throw new Error(added.error.message);
  return jar;
}

function stockOf(variantId: string): Promise<number> {
  return db.inventory
    .findUniqueOrThrow({ where: { variantId }, select: { quantity: true } })
    .then((row) => row.quantity);
}

type TransactionWork = (tx: Prisma.TransactionClient) => Promise<unknown>;
type RunTransaction = (work: TransactionWork, options?: { maxWait?: number; timeout?: number }) => Promise<unknown>;

/**
 * Run `change` at the start of the next interactive transaction, before its own work. The transaction
 * then reads the database as if another request had committed `change` just before it began.
 */
function changeBeforeNextTransaction(change: (tx: Prisma.TransactionClient) => Promise<unknown>) {
  const run = db.$transaction.bind(db) as unknown as RunTransaction;
  const next: RunTransaction = (work, options) => {
    if (typeof work !== "function") throw new Error("The next transaction was expected to be an interactive one.");
    return run(async (tx) => {
      await change(tx);
      return work(tx);
    }, options);
  };
  return vi.spyOn(db, "$transaction").mockImplementationOnce(next as unknown as typeof db.$transaction);
}

describe.skipIf(!hasSeededDatabase)("checkout: placing an order", () => {
  let fixture: CommerceFixture;

  beforeAll(async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    fixture = await createCommerceFixture();
  });

  afterAll(async () => {
    await fixture.destroy();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    sendEmail.mockClear();
  });

  it("places a demo order: paid, stock taken, cart cleared, confirmation sent", async () => {
    const variantId = fixture.products.plenty.variantIds[0];
    const stockBefore = await stockOf(variantId);
    const jar = await guestWithItem(variantId);
    const email = fixture.email("demo-buyer");

    const result = await runInRequest(jar, () =>
      placeOrder(null, checkoutInput(fixture, { email, expectedTotal: ONE_ITEM_TOTAL })),
    );
    if (!result.ok) throw new Error(result.error.message);
    const { outcome, productSlugs } = result.data;
    expect(outcome.kind).toBe("confirmed");
    expect(productSlugs).toEqual([fixture.products.plenty.slug]);

    const order = await db.order.findUniqueOrThrow({
      where: { number: outcome.orderNumber },
      select: { status: true, paymentStatus: true, grandTotal: true, shippingTotal: true, payments: true },
    });
    expect(order).toMatchObject({
      status: "PAID",
      paymentStatus: "SUCCEEDED",
      grandTotal: ONE_ITEM_TOTAL,
      shippingTotal: 0,
    });
    expect(order.payments[0]).toMatchObject({ provider: "DEMO", status: "SUCCEEDED", amount: ONE_ITEM_TOTAL });
    expect(await stockOf(variantId)).toBe(stockBefore - 1);
    expect((await runInRequest(jar, () => getCart())).lines).toHaveLength(0);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]?.[0]).toMatchObject({ to: email });
    expect(sendEmail.mock.calls[0]?.[0].subject).toContain(outcome.orderNumber);

    // Only the browser that placed the order sees its confirmation.
    const confirmation = await runInRequest(jar, () => getPlacedOrder(outcome.orderNumber));
    expect(confirmation?.order.number).toBe(outcome.orderNumber);
    expect(await runInRequest(new CookieJar(), () => getPlacedOrder(outcome.orderNumber))).toBeNull();
  });

  it("keeps the picture the product has when the order is written, not the one the cart showed", async () => {
    const product = fixture.products.sized;
    const jar = await guestWithItem(product.variantIds[0]);
    // A pictures save that commits after checkout priced the cart: the cart's picture (none here) is
    // gone, and only the new one has a file.
    const picture = storedProductImagePath(product.id, "black", "hero", "a".repeat(64));
    const save = changeBeforeNextTransaction((tx) =>
      tx.productImage.create({
        data: { productId: product.id, url: picture, alt: "Black, front", colorKey: "black", width: 1600, height: 1600 },
      }),
    );
    try {
      const result = await runInRequest(jar, () =>
        placeOrder(null, checkoutInput(fixture, { email: fixture.email("picture-buyer") })),
      );
      if (!result.ok) throw new Error(result.error.message);
      const item = await db.orderItem.findFirstOrThrow({
        where: { order: { number: result.data.outcome.orderNumber } },
        select: { imageUrl: true },
      });
      expect(item.imageUrl).toBe(picture);
    } finally {
      save.mockRestore();
    }
  });

  it("refuses to charge a total the shopper was not shown", async () => {
    const jar = await guestWithItem(fixture.products.plenty.variantIds[1]);
    const email = fixture.email("stale-total");
    const result = await runInRequest(jar, () =>
      placeOrder(null, checkoutInput(fixture, { email, expectedTotal: ONE_ITEM_TOTAL - 1 })),
    );
    expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await db.order.count({ where: { email } })).toBe(0);
  });

  it("refuses a shipping method that does not deliver to the address", async () => {
    const jar = await guestWithItem(fixture.products.plenty.variantIds[1]);
    const input = checkoutInput(fixture, {
      shippingMethodCode: fixture.shipping.nordic,
      shippingAddress: { ...checkoutInput(fixture).shippingAddress, country: "US", region: "NY", postalCode: "10001" },
    });
    const result = await runInRequest(jar, () => placeOrder(null, input));
    expect(result).toMatchObject({
      ok: false,
      error: { code: "VALIDATION", fieldErrors: { shippingMethodCode: expect.any(Array) } },
    });
  });

  it("cancels the order and keeps the cart when the demo payment is declined", async () => {
    const variantId = fixture.products.plenty.variantIds[0];
    const stockBefore = await stockOf(variantId);
    const jar = await guestWithItem(variantId);
    const email = fixture.email("buyer+decline");

    const result = await runInRequest(jar, () => placeOrder(null, checkoutInput(fixture, { email })));
    expect(result).toMatchObject({ ok: false, error: { code: "PAYMENT_FAILED" } });

    const order = await db.order.findFirstOrThrow({ where: { email }, select: { status: true, paymentStatus: true } });
    expect(order).toEqual({ status: "CANCELLED", paymentStatus: "FAILED" });
    expect(await stockOf(variantId)).toBe(stockBefore);
    expect((await runInRequest(jar, () => getCart())).lines).toHaveLength(1);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("never sells the last unit twice when two shoppers check out at the same time", async () => {
    const variantId = fixture.products.scarce.variantIds[0];
    const [first, second] = [await guestWithItem(variantId), await guestWithItem(variantId)];

    const results = await Promise.all([
      runInRequest(first, () => placeOrder(null, checkoutInput(fixture, { email: fixture.email("race-a") }))),
      runInRequest(second, () => placeOrder(null, checkoutInput(fixture, { email: fixture.email("race-b") }))),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toMatchObject({ ok: false, error: { code: "OUT_OF_STOCK" } });
    expect(await stockOf(variantId)).toBe(0);
  });

  it("counts a coupon redemption and enforces the per-customer limit", async () => {
    const email = fixture.email("coupon-buyer");
    const withCode = async (): Promise<CookieJar> => {
      const jar = await guestWithItem(fixture.products.plenty.variantIds[1]);
      const applied = await runInRequest(jar, () => applyCartCoupon(null, { code: fixture.coupons.tenPercent }));
      if (!applied.ok) throw new Error(applied.error.message);
      return jar;
    };

    const first = await runInRequest(await withCode(), () => placeOrder(null, checkoutInput(fixture, { email })));
    if (!first.ok) throw new Error(first.error.message);
    const order = await db.order.findUniqueOrThrow({
      where: { number: first.data.outcome.orderNumber },
      select: { discountTotal: true, couponCode: true },
    });
    expect(order).toEqual({ discountTotal: FIXTURE_PRICE / 10, couponCode: fixture.coupons.tenPercent });
    const coupon = await db.coupon.findUniqueOrThrow({ where: { code: fixture.coupons.tenPercent } });
    expect(coupon.usageCount).toBe(1);

    const second = await runInRequest(await withCode(), () => placeOrder(null, checkoutInput(fixture, { email })));
    expect(second).toMatchObject({ ok: false, error: { code: "COUPON_INVALID" } });
  });

  it("links a signed-in customer's order to the account", async () => {
    const user = await fixture.createCustomer("account-buyer");
    const jar = new CookieJar();
    const variantId = fixture.products.backorder.variantIds[0];
    await runInRequest(jar, () => addCartLine(user, { variantId, quantity: 1 }));

    const result = await runInRequest(jar, () => placeOrder(user, checkoutInput(fixture, { email: user.email })));
    if (!result.ok) throw new Error(result.error.message);
    const order = await db.order.findUniqueOrThrow({ where: { number: result.data.outcome.orderNumber } });
    expect(order.userId).toBe(user.id);
    // Backorders may take the shelf below zero.
    expect(await stockOf(variantId)).toBe(-1);
  });

  it("shows an account's order to its session only, and signing out forgets it", async () => {
    const user = await fixture.createCustomer("returning-buyer");
    const jar = new CookieJar();
    await runInRequest(jar, () => addCartLine(user, { variantId: fixture.products.plenty.variantIds[0], quantity: 1 }));
    const result = await runInRequest(jar, () => placeOrder(user, checkoutInput(fixture, { email: user.email })));
    if (!result.ok) throw new Error(result.error.message);
    const { orderNumber } = result.data.outcome;

    // The browser holds the confirmation cookie, but an account's order needs its session: on a shared
    // computer the next person must not see it, its address included.
    expect(jar.has(ORDER_CONFIRMATION_COOKIE)).toBe(true);
    expect(await runInRequest(jar, () => getPlacedOrder(orderNumber))).toBeNull();
    const token = await signIn(jar, user.id);
    expect((await runInRequest(jar, () => getPlacedOrder(orderNumber)))?.order.number).toBe(orderNumber);

    // Signing out leaves the next person nothing: no session, lists, order or delivery estimate.
    jar.set(CART_QUOTE_COOKIE, "estimate");
    await runInRequest(jar, () => endCustomerSession());
    for (const name of [COOKIE_NAMES.session, COOKIE_NAMES.cart, ORDER_CONFIRMATION_COOKIE, CART_QUOTE_COOKIE]) {
      expect(jar.has(name), name).toBe(false);
    }
    expect(await db.session.findUnique({ where: { tokenHash: hashToken(token) } })).toBeNull();
  });

  it("refuses an empty cart", async () => {
    const result = await runInRequest(new CookieJar(), () =>
      placeOrder(null, checkoutInput(fixture, { email: fixture.email("empty") })),
    );
    expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
  });
});
