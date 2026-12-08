import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sendEmail: async () => {},
}));

import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { addCartLine, applyCartCoupon } from "@/server/cart";
import { placeOrder } from "@/server/checkout";
import {
  applyOrderTransition,
  cancelOrderForCustomer,
  getOrderForCurrentUser,
  getOrderHistory,
  loadOrderDetail,
  TRACK_ORDER_NOT_FOUND_MESSAGE,
  TRACK_ORDER_RATE_LIMITS,
  trackOrder,
} from "@/server/orders";
import type { SessionUser } from "@/types/account";

import { hasSeededDatabase } from "../setup/test-db";
import { checkoutInput, createCommerceFixture, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";

interface PlacedOrder {
  id: string;
  number: string;
  email: string;
}

describe.skipIf(!hasSeededDatabase)("orders service", () => {
  let fixture: CommerceFixture;
  let customer: SessionUser;

  /** A paid demo order of one unit of the fixture's plenty product, optionally with a coupon. */
  async function placePaidOrder(user: SessionUser | null, couponCode?: string): Promise<PlacedOrder> {
    const jar = new CookieJar();
    const email = user?.email ?? fixture.email(`guest-${Math.random().toString(36).slice(2, 8)}`);
    await runInRequest(jar, () => addCartLine(user, { variantId: fixture.products.plenty.variantIds[0], quantity: 1 }));
    if (couponCode) await runInRequest(jar, () => applyCartCoupon(user, { code: couponCode }));
    const placed = await runInRequest(jar, () => placeOrder(user, checkoutInput(fixture, { email })));
    if (!placed.ok) throw new Error(placed.error.message);
    const order = await db.order.findUniqueOrThrow({ where: { number: placed.data.outcome.orderNumber } });
    return { id: order.id, number: order.number, email };
  }

  beforeAll(async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    fixture = await createCommerceFixture();
    customer = await fixture.createCustomer("orders-owner");
  });

  afterAll(async () => {
    await fixture.destroy();
    vi.unstubAllEnvs();
  });

  describe("applyOrderTransition", () => {
    it("ships an order with tracking details and records the timeline", async () => {
      const order = await placePaidOrder(null);
      const shipped = await applyOrderTransition({
        orderId: order.id,
        fulfillmentStatus: "SHIPPED",
        carrier: "PostNord",
        trackingNumber: "PN123456789DK",
        actorId: customer.id,
      });
      if (!shipped.ok) throw new Error(shipped.error.message);
      expect(shipped.data.changed).toBe(true);
      expect(shipped.data.order).toMatchObject({
        status: "SHIPPED",
        fulfillmentStatus: "SHIPPED",
        carrier: "PostNord",
      });
      expect(shipped.data.order.shippedAt).not.toBeNull();
      const messages = shipped.data.order.events.map((event) => event.message);
      expect(messages).toEqual(expect.arrayContaining(["Parcel handed to the carrier", "Order shipped"]));
      expect(messages.some((message) => message.includes("PN123456789DK"))).toBe(true);

      const again = await applyOrderTransition({
        orderId: order.id,
        fulfillmentStatus: "SHIPPED",
        carrier: "PostNord",
      });
      expect(again.ok && again.data.changed).toBe(false);

      const backwards = await applyOrderTransition({ orderId: order.id, status: "PENDING" });
      expect(backwards).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
      const tooLate = await applyOrderTransition({ orderId: order.id, status: "CANCELLED" });
      expect(tooLate).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    });

    it("cancelling before shipping restocks the items and gives the coupon redemption back", async () => {
      const variantId = fixture.products.plenty.variantIds[0];
      const order = await placePaidOrder(null, fixture.coupons.singleUse);
      const couponBefore = await db.coupon.findUniqueOrThrow({ where: { code: fixture.coupons.singleUse } });
      expect(couponBefore.usageCount).toBe(1);
      const stockBefore = await db.inventory.findUniqueOrThrow({ where: { variantId } });

      const cancelled = await applyOrderTransition({ orderId: order.id, status: "CANCELLED" });
      if (!cancelled.ok) throw new Error(cancelled.error.message);
      expect(cancelled.data.order).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUNDED" });
      expect(cancelled.data.restockedProductSlugs).toEqual([fixture.products.plenty.slug]);
      expect((await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity).toBe(stockBefore.quantity + 1);
      expect((await db.coupon.findUniqueOrThrow({ where: { code: fixture.coupons.singleUse } })).usageCount).toBe(0);
    });

    it("keeps staff notes out of the customer's view", async () => {
      const order = await placePaidOrder(null);
      const noted = await applyOrderTransition({ orderId: order.id, note: "Gift wrap requested by phone." });
      if (!noted.ok) throw new Error(noted.error.message);
      expect(noted.data.order.events.some((event) => event.type === "note")).toBe(true);
      const customerView = await loadOrderDetail(order.id, "customer");
      expect(customerView?.events.some((event) => event.type === "note")).toBe(false);
    });
  });

  describe("trackOrder", () => {
    it("finds an order by number and email, and answers the same for a wrong email or an unknown number", async () => {
      const order = await placePaidOrder(null);
      const found = await runInRequest(new CookieJar(), () =>
        trackOrder({ orderNumber: order.number.toLowerCase(), email: order.email.toUpperCase() }),
      );
      if (!found.ok) throw new Error(found.error.message);
      expect(found.data.order.number).toBe(order.number);
      expect(found.data.steps.find((step) => step.key === "paid")?.state).toBe("current");

      const wrongEmail = await runInRequest(new CookieJar(), () =>
        trackOrder({ orderNumber: order.number, email: fixture.email("someone-else") }),
      );
      const unknown = await runInRequest(new CookieJar(), () =>
        trackOrder({ orderNumber: "SOT-ZZZZZ9", email: order.email }),
      );
      expect(wrongEmail).toEqual({ ok: false, error: { code: "NOT_FOUND", message: TRACK_ORDER_NOT_FOUND_MESSAGE } });
      expect(unknown).toEqual(wrongEmail);
    });

    it("limits guesses per order number, whatever address they come from", async () => {
      const orderNumber = "SOT-RATE22";
      const attempt = (index: number) =>
        runInRequest(new CookieJar(), () => trackOrder({ orderNumber, email: fixture.email(`guess-${index}`) }));
      for (let index = 0; index < TRACK_ORDER_RATE_LIMITS.perOrder.limit; index += 1) {
        expect(await attempt(index)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      }
      expect(await attempt(TRACK_ORDER_RATE_LIMITS.perOrder.limit)).toMatchObject({
        ok: false,
        error: { code: "RATE_LIMITED" },
      });
    });
  });

  describe("customer access", () => {
    it("lets only the owner cancel, and only before the order is packed", async () => {
      const stranger = await fixture.createCustomer("orders-stranger");
      const order = await placePaidOrder(customer);

      const denied = await cancelOrderForCustomer(stranger, { orderNumber: order.number });
      expect(denied).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });

      const packedOrder = await placePaidOrder(customer);
      await applyOrderTransition({ orderId: packedOrder.id, fulfillmentStatus: "PACKED" });
      const tooLate = await cancelOrderForCustomer(customer, { orderNumber: packedOrder.number });
      expect(tooLate).toMatchObject({ ok: false, error: { code: "CONFLICT" } });

      const cancelled = await cancelOrderForCustomer(customer, { orderNumber: order.number });
      if (!cancelled.ok) throw new Error(cancelled.error.message);
      expect(cancelled.data.order.status).toBe("CANCELLED");
    });

    it("shows the signed-in customer their own orders only", async () => {
      const order = await placePaidOrder(customer);
      const someoneElses = await placePaidOrder(null);
      const jar = new CookieJar();
      await runInRequest(jar, () => createSession(customer.id));

      const history = await runInRequest(jar, () => getOrderHistory(1));
      expect(history.items.map((item) => item.number)).toContain(order.number);
      expect(history.items.map((item) => item.number)).not.toContain(someoneElses.number);
      expect(history.page).toBe(1);

      expect((await runInRequest(jar, () => getOrderForCurrentUser(order.number)))?.order.number).toBe(order.number);
      expect(await runInRequest(jar, () => getOrderForCurrentUser(someoneElses.number))).toBeNull();
    });
  });
});
