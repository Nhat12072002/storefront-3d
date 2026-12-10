import { randomBytes } from "node:crypto";

import Stripe from "stripe";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** Stands in for Stripe Checkout: every order gets a hosted page, the outcome arrives by webhook. */
const { fakeStripe, sendEmail, findCheckoutSession } = vi.hoisted(() => ({
  fakeStripe: {
    kind: "STRIPE" as const,
    getMode: () => ({ provider: "STRIPE" as const, isTestMode: true, label: "Card payment", description: "Test" }),
    startPayment: async (request: { orderNumber: string }) => ({
      kind: "redirect" as const,
      reference: `cs_test_${request.orderNumber}`,
      method: "card",
      redirectUrl: `https://checkout.stripe.com/c/pay/cs_test_${request.orderNumber}`,
    }),
    refundPayment: async (sessionId: string): Promise<{ ok: true } | { ok: false; reason: string }> =>
      sessionId.startsWith("cs_test_") ? { ok: true } : { ok: false, reason: "No such Checkout Session." },
    voidPayment: async () => ({ ok: true as const }),
  },
  sendEmail: vi.fn<(message: { to: string; subject: string }) => Promise<void>>(async () => {}),
  /** Stands in for asking Stripe which Checkout Session created a PaymentIntent ("pi_<session id>"). */
  findCheckoutSession: vi.fn<(paymentIntentId: string) => Promise<string | null>>(async (paymentIntentId) =>
    paymentIntentId.startsWith("pi_") ? paymentIntentId.slice("pi_".length) : null,
  ),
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
vi.mock("@/lib/payments", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getPaymentProvider: () => fakeStripe,
  // Every order of this file is paid with fakeStripe, so refunds go back through it too.
  getPaymentProviderFor: () => fakeStripe,
  findStripeCheckoutSessionId: findCheckoutSession,
}));

import { POST } from "@/app/api/webhooks/stripe/route";
import { db } from "@/lib/db";
import { addCartLine } from "@/server/cart";
import { CacheTags } from "@/server/cache-tags";
import { placeOrder } from "@/server/checkout";
import { applyOrderTransition } from "@/server/orders";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { checkoutInput, createCommerceFixture, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";

const WEBHOOK_SECRET = "whsec_integration_test_secret";

interface PendingOrder {
  id: string;
  number: string;
  sessionId: string;
  cartId: string;
  variantId: string;
}

function sessionEvent(type: string, order: PendingOrder, paymentStatus: "paid" | "unpaid"): Record<string, unknown> {
  return {
    id: `evt_${randomBytes(8).toString("hex")}`,
    object: "event",
    type,
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 1,
    data: {
      object: {
        id: order.sessionId,
        object: "checkout.session",
        status: type === "checkout.session.expired" ? "expired" : "complete",
        payment_status: paymentStatus,
        client_reference_id: order.id,
        metadata: { orderId: order.id, orderNumber: order.number, cartId: order.cartId },
      },
    },
  };
}

function refundEvent(
  order: PendingOrder,
  { isFullRefund = true, orderId = order.id }: { isFullRefund?: boolean; orderId?: string } = {},
): Record<string, unknown> {
  return {
    id: `evt_${randomBytes(8).toString("hex")}`,
    object: "event",
    type: "charge.refunded",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 1,
    data: {
      object: {
        id: `ch_${randomBytes(8).toString("hex")}`,
        object: "charge",
        payment_intent: `pi_${order.sessionId}`,
        refunded: isFullRefund,
        metadata: { orderId, orderNumber: order.number, cartId: order.cartId },
      },
    },
  };
}

function deliver(event: Record<string, unknown>, secret = WEBHOOK_SECRET): Promise<Response> {
  const payload = JSON.stringify(event);
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret });
  return POST(
    new Request("http://localhost/api/webhooks/stripe", {
      method: "POST",
      body: payload,
      headers: { "stripe-signature": signature },
    }),
  );
}

describe.skipIf(!hasSeededDatabase)("checkout: Stripe Checkout and its webhook", () => {
  let fixture: CommerceFixture;

  async function placePendingOrder(label: string): Promise<PendingOrder> {
    const jar = new CookieJar();
    const variantId = fixture.products.plenty.variantIds[0];
    const added = await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 }));
    if (!added.ok || !added.data.id) throw new Error("The cart could not be filled.");
    const placed = await runInRequest(jar, () =>
      placeOrder(null, checkoutInput(fixture, { email: fixture.email(label) })),
    );
    if (!placed.ok) throw new Error(placed.error.message);
    expect(placed.data.outcome.kind).toBe("redirect");
    const order = await db.order.findUniqueOrThrow({
      where: { number: placed.data.outcome.orderNumber },
      select: { id: true, number: true, payments: { select: { providerRef: true } } },
    });
    const sessionId = order.payments[0]?.providerRef ?? "";
    return { id: order.id, number: order.number, sessionId, cartId: added.data.id, variantId };
  }

  beforeAll(async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", WEBHOOK_SECRET);
    fixture = await createCommerceFixture();
  });

  afterAll(async () => {
    await fixture.destroy();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    sendEmail.mockClear();
    findCheckoutSession.mockClear();
    resetCacheCalls();
  });

  it("keeps a hosted-payment order pending, with the cart intact, until Stripe confirms it", async () => {
    const order = await placePendingOrder("hosted");
    const stored = await db.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true } });
    expect(stored.status).toBe("PENDING");
    expect(order.sessionId).toBe(`cs_test_${order.number}`);
    expect(await db.cartItem.count({ where: { cartId: order.cartId } })).toBe(1);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("marks the order paid, clears the cart and emails the customer once, however often Stripe delivers", async () => {
    const order = await placePendingOrder("paid");
    const event = sessionEvent("checkout.session.completed", order, "paid");

    expect((await deliver(event)).status).toBe(200);
    const paid = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true, paymentStatus: true, paidAt: true, payments: { select: { status: true } } },
    });
    expect(paid).toMatchObject({ status: "PAID", paymentStatus: "SUCCEEDED", payments: [{ status: "SUCCEEDED" }] });
    expect(paid.paidAt).not.toBeNull();
    expect(await db.cartItem.count({ where: { cartId: order.cartId } })).toBe(0);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(cacheCalls).toContainEqual({ fn: "revalidateTag", args: [CacheTags.orders, "max"] });

    expect((await deliver(event)).status).toBe(200);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("cancels an order whose payment page expired and puts the stock back", async () => {
    const order = await placePendingOrder("expired");
    const stockBefore = await db.inventory.findUniqueOrThrow({ where: { variantId: order.variantId } });

    expect((await deliver(sessionEvent("checkout.session.expired", order, "unpaid"))).status).toBe(200);
    const cancelled = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true, paymentStatus: true },
    });
    expect(cancelled).toEqual({ status: "CANCELLED", paymentStatus: "CANCELLED" });
    const stockAfter = await db.inventory.findUniqueOrThrow({ where: { variantId: order.variantId } });
    expect(stockAfter.quantity).toBe(stockBefore.quantity + 1);
    expect(cacheCalls).toContainEqual({
      fn: "revalidateTag",
      args: [CacheTags.product(fixture.products.plenty.slug), "max"],
    });
  });

  it("rejects payloads that are not signed with the webhook secret", async () => {
    const order = await placePendingOrder("forged");
    const response = await deliver(sessionEvent("checkout.session.completed", order, "paid"), "whsec_wrong_secret");
    expect(response.status).toBe(400);
    const stored = await db.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true } });
    expect(stored.status).toBe("PENDING");
  });

  it("answers 503 while the webhook secret is not configured", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    try {
      const response = await POST(new Request("http://localhost/api/webhooks/stripe", { method: "POST", body: "{}" }));
      expect(response.status).toBe(503);
    } finally {
      vi.stubEnv("STRIPE_WEBHOOK_SECRET", WEBHOOK_SECRET);
    }
  });

  describe("refunds", () => {
    async function placePaidOrder(label: string): Promise<PendingOrder> {
      const order = await placePendingOrder(label);
      expect((await deliver(sessionEvent("checkout.session.completed", order, "paid"))).status).toBe(200);
      resetCacheCalls();
      return order;
    }

    async function paymentState(orderId: string) {
      return db.order.findUniqueOrThrow({
        where: { id: orderId },
        select: {
          status: true,
          payments: { select: { status: true } },
          events: { where: { type: "payment" }, select: { message: true } },
        },
      });
    }

    it("records a full refund made in the Stripe dashboard once, and leaves the order to staff", async () => {
      const order = await placePaidOrder("dashboard-refund");
      const event = refundEvent(order);

      expect((await deliver(event)).status).toBe(200);
      expect(findCheckoutSession).toHaveBeenCalledWith(`pi_${order.sessionId}`);
      expect(await paymentState(order.id)).toEqual({
        status: "PAID",
        payments: [{ status: "REFUNDED" }],
        events: [{ message: "Payment refunded in full." }],
      });
      expect(cacheCalls).toContainEqual({ fn: "revalidateTag", args: [CacheTags.orders, "max"] });

      resetCacheCalls();
      expect((await deliver(event)).status).toBe(200);
      expect((await paymentState(order.id)).events).toHaveLength(1);
      expect(cacheCalls).toEqual([]);
    });

    it("records a refund the database refused at first, then lets staff cancel without refunding twice", async () => {
      const order = await placePaidOrder("refused-refund");
      const refund = vi.spyOn(fakeStripe, "refundPayment");
      const refused = vi.spyOn(db, "$transaction").mockRejectedValueOnce(new Error("database is locked"));
      const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
      try {
        // Stripe gets a 500 and delivers the event again later.
        expect((await deliver(refundEvent(order))).status).toBe(500);
        expect((await paymentState(order.id)).payments).toEqual([{ status: "SUCCEEDED" }]);
        refused.mockRestore();

        expect((await deliver(refundEvent(order))).status).toBe(200);
        expect((await paymentState(order.id)).payments).toEqual([{ status: "REFUNDED" }]);

        const cancelled = await applyOrderTransition({ orderId: order.id, status: "CANCELLED" });
        expect(cancelled.ok).toBe(true);
        expect(refund).not.toHaveBeenCalled();
        const stored = await db.order.findUniqueOrThrow({
          where: { id: order.id },
          select: { status: true, paymentStatus: true },
        });
        expect(stored).toEqual({ status: "CANCELLED", paymentStatus: "REFUNDED" });
      } finally {
        refused.mockRestore();
        refund.mockRestore();
        logged.mockRestore();
      }
    });

    describe("of a payment that arrives after the order was cancelled", () => {
      const REFUNDED_LINE = "Payment received after the order was cancelled. It was refunded.";

      async function placeCancelledOrder(label: string): Promise<PendingOrder> {
        const order = await placePendingOrder(label);
        expect((await deliver(sessionEvent("checkout.session.expired", order, "unpaid"))).status).toBe(200);
        return order;
      }

      function latePaymentLines(events: readonly { message: string }[]): string[] {
        return events.map((event) => event.message).filter((message) => message.startsWith("Payment received after"));
      }

      it("gives the money back once, however often Stripe delivers the payment", async () => {
        const order = await placeCancelledOrder("late-payment");
        const refund = vi.spyOn(fakeStripe, "refundPayment");
        try {
          const paid = sessionEvent("checkout.session.completed", order, "paid");
          expect((await deliver(paid)).status).toBe(200);
          expect((await deliver(paid)).status).toBe(200);
          expect(refund).toHaveBeenCalledTimes(1);
          expect(refund).toHaveBeenCalledWith(order.sessionId);
          const state = await paymentState(order.id);
          expect(state).toMatchObject({ status: "CANCELLED", payments: [{ status: "REFUNDED" }] });
          expect(latePaymentLines(state.events)).toEqual([REFUNDED_LINE]);
        } finally {
          refund.mockRestore();
        }
      });

      it("keeps the refund when a second delivery at the same moment is refused by Stripe", async () => {
        const order = await placeCancelledOrder("late-payment-twice");
        // Both deliveries ask for the refund before either records it. Stripe refunds once (the
        // idempotency key) and refuses the other call while the refund is in progress; that answer
        // comes last here, after the refund was recorded, which is when a stale write would undo it.
        const secondAsked = Promise.withResolvers<void>();
        const firstRecorded = Promise.withResolvers<void>();
        let calls = 0;
        const refund = vi.spyOn(fakeStripe, "refundPayment").mockImplementation(async () => {
          calls += 1;
          if (calls === 1) {
            await secondAsked.promise;
            return { ok: true };
          }
          secondAsked.resolve();
          await firstRecorded.promise;
          return { ok: false, reason: "A refund of this payment is in progress." };
        });
        try {
          const paid = sessionEvent("checkout.session.completed", order, "paid");
          const first = deliver(paid);
          const second = deliver(paid);
          expect((await first).status).toBe(200);
          firstRecorded.resolve();
          expect((await second).status).toBe(200);
          expect(refund).toHaveBeenCalledTimes(2);
          const state = await paymentState(order.id);
          expect(state.payments).toEqual([{ status: "REFUNDED" }]);
          expect(latePaymentLines(state.events)).toEqual([REFUNDED_LINE]);
        } finally {
          refund.mockRestore();
        }
      });
    });

    it("leaves the payment alone after a partial refund", async () => {
      const order = await placePaidOrder("partial-refund");
      expect((await deliver(refundEvent(order, { isFullRefund: false }))).status).toBe(200);
      expect(findCheckoutSession).not.toHaveBeenCalledWith(`pi_${order.sessionId}`);
      expect((await paymentState(order.id)).payments).toEqual([{ status: "SUCCEEDED" }]);
    });

    it("acknowledges refunds of payments this store does not know, or of another order", async () => {
      const order = await placePaidOrder("foreign-refund");
      const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      try {
        const unknown = { ...order, sessionId: "cs_test_unknown" };
        expect((await deliver(refundEvent(unknown))).status).toBe(200);
        findCheckoutSession.mockResolvedValueOnce(null);
        expect((await deliver(refundEvent(order))).status).toBe(200);
        expect((await deliver(refundEvent(order, { orderId: "another-order" }))).status).toBe(200);
        expect((await paymentState(order.id)).payments).toEqual([{ status: "SUCCEEDED" }]);
        expect(warned).toHaveBeenCalledTimes(3);
      } finally {
        warned.mockRestore();
      }
    });
  });

  it("acknowledges events about sessions this store does not know", async () => {
    const unknown: PendingOrder = {
      id: "unknown",
      number: "SOT-ZZZZZZ",
      sessionId: "cs_test_unknown",
      cartId: "",
      variantId: "",
    };
    const response = await deliver(sessionEvent("checkout.session.completed", unknown, "paid"));
    expect(response.status).toBe(200);
  });
});
