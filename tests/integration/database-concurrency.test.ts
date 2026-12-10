import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sendEmail: vi.fn(async () => {}),
}));

import { OrderStatus, ReviewStatus, Role } from "@/generated/prisma/enums";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { addressBookEntrySchema } from "@/lib/validation/account";
import { saveAddress, setDefaultAddress } from "@/server/account";
import { setReviewStatus } from "@/server/admin";
import { addCartLine, applyCartCoupon, mergeGuestCartIntoUser } from "@/server/cart";
import { placeOrder } from "@/server/checkout";
import { subscribeToNewsletter } from "@/server/engagement";
import { applyOrderTransition } from "@/server/orders";
import { submitReview } from "@/server/reviews";
import { mergeGuestWishlistIntoUser, toggleWishlistItem } from "@/server/wishlist";
import type { SessionUser } from "@/types/account";
import type { ActionResult } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { checkoutInput, createCommerceFixture, danishAddress, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";

/**
 * The same requests, sent at the same moment. On SQLite these always took turns (one writer, and one
 * transaction at a time per process); on PostgreSQL transactions run side by side, so every read-then-
 * write must hold on its own (docs/DATABASES.md, "Concurrency"). Run on both providers.
 */

function stockOf(variantId: string): Promise<number> {
  return db.inventory.findUniqueOrThrow({ where: { variantId }, select: { quantity: true } }).then((row) => row.quantity);
}

function salesOf(productId: string): Promise<number> {
  return db.product.findUniqueOrThrow({ where: { id: productId }, select: { salesCount: true } }).then((row) => row.salesCount);
}

function unwrap<T>(result: ActionResult<T>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}

function successes(results: ReadonlyArray<ActionResult<unknown>>): number {
  return results.filter((result) => result.ok).length;
}

const times = <T>(count: number, make: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => make(index));

describe.skipIf(!hasSeededDatabase)("database concurrency", () => {
  let fixture: CommerceFixture;

  beforeAll(async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    fixture = await createCommerceFixture();
  });

  afterAll(async () => {
    await db.newsletterSubscriber.deleteMany({ where: { email: { endsWith: `@itest-${fixture.run}.example` } } });
    await fixture.destroy();
    vi.unstubAllEnvs();
  });

  /** A guest browser whose cart holds one unit of each variant, added in this order. */
  async function guestCart(variantIds: readonly string[], couponCode?: string): Promise<CookieJar> {
    const jar = new CookieJar();
    for (const variantId of variantIds) unwrap(await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 })));
    if (couponCode) unwrap(await runInRequest(jar, () => applyCartCoupon(null, { code: couponCode })));
    return jar;
  }

  /** Four variants with their own stock rows, so checkouts of them do not queue for one inventory row. */
  function separateVariants(): string[] {
    return [...fixture.products.plenty.variantIds, ...fixture.products.sized.variantIds];
  }

  async function signedInAdmin(): Promise<CookieJar> {
    const admin = await fixture.createCustomer("concurrency-admin");
    await db.user.update({ where: { id: admin.id }, data: { role: Role.ADMIN } });
    const jar = new CookieJar();
    await runInRequest(jar, () => createSession(admin.id));
    return jar;
  }

  describe("checkout", () => {
    it("takes every unit once when carts holding the same variants in opposite orders check out at once", async () => {
      const [first, second] = fixture.products.plenty.variantIds;
      const [stockA, stockB, sales] = [await stockOf(first), await stockOf(second), await salesOf(fixture.products.plenty.id)];
      const jars = await Promise.all(times(6, (index) => guestCart(index % 2 === 0 ? [first, second] : [second, first])));

      const results = await Promise.all(
        jars.map((jar, index) =>
          runInRequest(jar, () => placeOrder(null, checkoutInput(fixture, { email: fixture.email(`crossed-${index}`) }))),
        ),
      );

      expect(successes(results)).toBe(6);
      expect([await stockOf(first), await stockOf(second)]).toEqual([stockA - 6, stockB - 6]);
      expect(await salesOf(fixture.products.plenty.id)).toBe(sales + 12);
    });

    it("lets one email use a once-per-customer code once, however many checkouts it starts at once", async () => {
      const code = fixture.coupons.tenPercent;
      const email = fixture.email("coupon-twice");
      const jars = await Promise.all(separateVariants().map((variantId) => guestCart([variantId], code)));

      const results = await Promise.all(jars.map((jar) => runInRequest(jar, () => placeOrder(null, checkoutInput(fixture, { email })))));

      expect(successes(results)).toBe(1);
      for (const result of results.filter((entry) => !entry.ok)) {
        expect(result).toMatchObject({ ok: false, error: { code: "COUPON_INVALID" } });
      }
      expect(await db.order.count({ where: { email, couponCode: code } })).toBe(1);
      expect((await db.coupon.findUniqueOrThrow({ where: { code } })).usageCount).toBe(1);
    });

    it("waits for a checkout still writing an order with the code before counting the email's uses", async () => {
      const code = fixture.coupons.tenPercent;
      const email = fixture.email("coupon-held");
      const jar = await guestCart([fixture.products.sized.variantIds[0]], code);
      const coupon = await db.coupon.findUniqueOrThrow({ where: { code }, select: { id: true } });
      // Another checkout with this email and code is inside its transaction: it has counted the use but
      // not committed its order yet.
      let release = (): void => {};
      let isHolding = false;
      const holding = db.$transaction(
        async (tx) => {
          await tx.coupon.update({ where: { id: coupon.id }, data: { usageCount: { increment: 1 } } });
          await tx.order.create({
            data: {
              number: `SOT-H${fixture.run}`.toUpperCase(),
              email,
              couponId: coupon.id,
              couponCode: code,
              subtotal: 0,
              shippingTotal: 0,
              taxTotal: 0,
              grandTotal: 0,
              shippingMethodName: "Ground",
              shippingAddress: danishAddress(),
              billingAddress: danishAddress(),
            },
          });
          isHolding = true;
          await new Promise<void>((resolve) => {
            release = resolve;
          });
        },
        { timeout: 20_000 },
      );
      while (!isHolding) await new Promise((resolve) => setTimeout(resolve, 10));

      const placing = runInRequest(jar, () => placeOrder(null, checkoutInput(fixture, { email })));
      await new Promise((resolve) => setTimeout(resolve, 500));
      release();
      await holding;

      expect(await placing).toMatchObject({ ok: false, error: { code: "COUPON_INVALID" } });
      expect(await db.order.count({ where: { email } })).toBe(1);
    });

    it("never redeems a code past its total limit", async () => {
      const code = fixture.coupons.singleUse;
      const jars = await Promise.all(separateVariants().map((variantId) => guestCart([variantId], code)));

      const results = await Promise.all(
        jars.map((jar, index) =>
          runInRequest(jar, () => placeOrder(null, checkoutInput(fixture, { email: fixture.email(`single-${index}`) }))),
        ),
      );

      expect(successes(results)).toBe(1);
      expect((await db.coupon.findUniqueOrThrow({ where: { code } })).usageCount).toBe(1);
    });
  });

  describe("orders", () => {
    it("cancels an order once when two requests cancel it at the same moment", async () => {
      const variantId = fixture.products.sized.variantIds[0];
      const [stock, sales] = [await stockOf(variantId), await salesOf(fixture.products.sized.id)];
      const jar = await guestCart([variantId]);
      const placed = unwrap(await runInRequest(jar, () => placeOrder(null, checkoutInput(fixture, { email: fixture.email("cancel-twice") }))));
      const { id: orderId } = await db.order.findUniqueOrThrow({ where: { number: placed.outcome.orderNumber }, select: { id: true } });
      expect(await stockOf(variantId)).toBe(stock - 1);

      const results = await Promise.all(times(2, () => applyOrderTransition({ orderId, status: OrderStatus.CANCELLED })));

      expect(results.filter((result) => result.ok && result.data.changed)).toHaveLength(1);
      expect(await stockOf(variantId)).toBe(stock);
      expect(await salesOf(fixture.products.sized.id)).toBe(sales);
      expect(await db.orderEvent.count({ where: { orderId, toStatus: OrderStatus.CANCELLED } })).toBe(1);
    });
  });

  describe("reviews", () => {
    async function expectRatingMatchesReviews(productId: string): Promise<void> {
      const [product, published] = await Promise.all([
        db.product.findUniqueOrThrow({ where: { id: productId }, select: { ratingAverage: true, ratingCount: true } }),
        db.review.aggregate({ where: { productId, status: ReviewStatus.PUBLISHED }, _avg: { rating: true }, _count: { _all: true } }),
      ]);
      expect(product.ratingCount).toBe(published._count._all);
      expect(product.ratingAverage).toBeCloseTo(published._avg.rating ?? 0, 2);
    }

    it("counts every review in the rating when customers review one product at once", async () => {
      const productId = fixture.products.backorder.id;
      const customers = await Promise.all(times(6, (index) => fixture.createCustomer(`reviewer-${index}`)));

      const results = await Promise.all(
        customers.map((customer, index) =>
          submitReview(customer, {
            productId,
            rating: (index % 5) + 1,
            title: `Review number ${index}`,
            body: "Written at the same moment as five others, to test the rating count.",
          }),
        ),
      );

      expect(successes(results)).toBe(6);
      expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).ratingCount).toBe(6);
      await expectRatingMatchesReviews(productId);
    });

    it("keeps the rating right when staff moderate two reviews of one product at once", async () => {
      const productId = fixture.products.soldOut.id;
      const reviewIds = await Promise.all(
        [5, 4, 2, 1].map(async (rating, index) => {
          const review = await db.review.create({
            data: { productId, rating, authorName: `Moderated ${index}`, title: "To moderate", body: "A review to moderate." },
            select: { id: true },
          });
          return review.id;
        }),
      );
      const adminJar = await signedInAdmin();

      const results = await Promise.all(
        reviewIds.slice(0, 2).map((reviewId) => runInRequest(adminJar, () => setReviewStatus({ reviewId, status: ReviewStatus.REJECTED }))),
      );

      expect(successes(results)).toBe(2);
      expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).ratingCount).toBe(2);
      await expectRatingMatchesReviews(productId);
    });
  });

  describe("address book", () => {
    const entry = (lastName: string) =>
      addressBookEntrySchema.parse({ ...danishAddress(lastName), label: "", isDefaultShipping: false, isDefaultBilling: false });

    async function defaults(user: SessionUser): Promise<{ shipping: number; billing: number }> {
      const [shipping, billing] = await Promise.all([
        db.address.count({ where: { userId: user.id, isDefaultShipping: true } }),
        db.address.count({ where: { userId: user.id, isDefaultBilling: true } }),
      ]);
      return { shipping, billing };
    }

    it("makes exactly one of the first addresses, saved at once, the default", async () => {
      const user = await fixture.createCustomer("first-addresses");

      const results = await Promise.all(["One", "Two", "Three"].map((name) => saveAddress(user, { addressId: null, entry: entry(name) })));

      expect(successes(results)).toBe(3);
      expect(await defaults(user)).toEqual({ shipping: 1, billing: 1 });
    });

    it("keeps one default when two addresses are made the default at once", async () => {
      const user = await fixture.createCustomer("default-race");
      const saved = [];
      for (const name of ["Home", "Studio", "Office"]) saved.push(unwrap(await saveAddress(user, { addressId: null, entry: entry(name) })));
      const [, studio, office] = saved;

      for (let round = 0; round < 3; round += 1) {
        const results = await Promise.all([
          setDefaultAddress(user, { addressId: studio.id, kind: "shipping" }),
          setDefaultAddress(user, { addressId: office.id, kind: "shipping" }),
          setDefaultAddress(user, { addressId: studio.id, kind: "billing" }),
          setDefaultAddress(user, { addressId: office.id, kind: "billing" }),
        ]);
        expect(successes(results)).toBe(4);
        expect(await defaults(user)).toEqual({ shipping: 1, billing: 1 });
      }
    });
  });

  describe("carts, wishlists and the newsletter", () => {
    it("adds a variant from two tabs at once without an error", async () => {
      const jar = await guestCart([fixture.products.plenty.variantIds[0]]);
      const variantId = fixture.products.sized.variantIds[1];

      const results = await Promise.all(times(2, () => runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 }))));

      expect(successes(results)).toBe(2);
      const cart = unwrap(results[1]);
      expect(cart.lines.filter((line) => line.variantId === variantId)).toHaveLength(1);
    });

    it("merges a guest cart once when a sign-in is sent twice", async () => {
      const user = await fixture.createCustomer("cart-merge-twice");
      const [guestVariant, ownVariant] = [fixture.products.sized.variantIds[0], fixture.products.plenty.variantIds[1]];
      unwrap(await runInRequest(new CookieJar(), () => addCartLine(user, { variantId: ownVariant, quantity: 1 })));
      const guestJar = await guestCart([guestVariant]);

      await Promise.all(times(2, () => runInRequest(guestJar, () => mergeGuestCartIntoUser(user.id))));

      const cart = await db.cart.findUniqueOrThrow({
        where: { userId: user.id },
        select: { items: { select: { variantId: true, quantity: true } } },
      });
      expect(cart.items.sort((a, b) => a.variantId.localeCompare(b.variantId))).toEqual(
        [
          { variantId: guestVariant, quantity: 1 },
          { variantId: ownVariant, quantity: 1 },
        ].sort((a, b) => a.variantId.localeCompare(b.variantId)),
      );
    });

    it("merges a guest wishlist once when a sign-in is sent twice", async () => {
      const user = await fixture.createCustomer("wishlist-merge-twice");
      const { scarce, backorder, sized } = fixture.products;
      unwrap(await runInRequest(new CookieJar(), () => toggleWishlistItem(user, { productId: scarce.id })));
      const guestJar = new CookieJar();
      for (const productId of [backorder.id, sized.id]) {
        unwrap(await runInRequest(guestJar, () => toggleWishlistItem(null, { productId })));
      }

      await Promise.all(times(2, () => runInRequest(guestJar, () => mergeGuestWishlistIntoUser(user.id))));

      const wishlist = await db.wishlist.findUniqueOrThrow({ where: { userId: user.id }, select: { items: { select: { productId: true } } } });
      expect(wishlist.items.map((item) => item.productId).sort()).toEqual([scarce.id, backorder.id, sized.id].sort());
      expect(await db.wishlist.count({ where: { userId: null, items: { some: { productId: sized.id } } } })).toBe(0);
    });

    it("subscribes an address once when the form is sent several times at once", async () => {
      const email = fixture.email("newsletter-burst");

      const results = await Promise.all(times(5, () => subscribeToNewsletter(email, "footer")));

      expect(successes(results)).toBe(5);
      expect(await db.newsletterSubscriber.count({ where: { email } })).toBe(1);
    });
  });
});
