import "server-only";

import { io } from "next/cache";

import { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import {
  findStripeCheckoutSessionId,
  getPaymentProviderFor,
  STRIPE_PAYMENT_METHOD,
  type StripePaymentEvent,
} from "@/lib/payments";
import { applyOrderTransition, recordProviderRefund } from "@/server/orders";

import { clearPurchasedLines } from "./cart-cleanup";
import { sendOrderConfirmation } from "./confirmation-email";

/** What a webhook event changed, so the route can expire the right caches. */
export interface PaymentEventOutcome {
  /** The order the event was about; null when it is not one of ours or the event is ignored. */
  orderNumber: string | null;
  changed: boolean;
  /** Products whose units went back on the shelf: expire `productTags(slug)` for each. */
  restockedProductSlugs: string[];
}

type SessionEvent = Exclude<StripePaymentEvent, { kind: "ignored" | "refunded" }>;
type RefundEvent = Extract<StripePaymentEvent, { kind: "refunded" }>;

const NOTHING_CHANGED: PaymentEventOutcome = { orderNumber: null, changed: false, restockedProductSlugs: [] };
/** Deliveries of one event can arrive together and queue for the payment row; give them time. */
const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

const FAILURE_REASONS = {
  failed: "The payment failed.",
  expired: "The payment page expired before the payment was made.",
} as const;

/** The order a Checkout Session paid for, found by the session id we stored (metadata only cross-checks). */
async function findSessionOrder(event: SessionEvent) {
  const payment = await db.payment.findUnique({
    where: { providerRef: event.sessionId },
    select: { status: true, order: { select: { id: true, number: true, status: true } } },
  });
  if (!payment || (event.orderId !== null && event.orderId !== payment.order.id)) return null;
  return payment;
}

/**
 * Money arrived for an order that was cancelled meanwhile: give it back and say so on the timeline.
 * Stripe may deliver the event twice at once. Its idempotency key makes the refund happen once, and the
 * write below never moves a payment back from REFUNDED nor repeats a line: when the other delivery got
 * the refund and this one did not (Stripe answers "in progress" to the second call), the refund stands.
 */
async function refundLatePayment(orderId: string, sessionId: string): Promise<boolean> {
  const provider = getPaymentProviderFor("STRIPE");
  const refund = provider ? await provider.refundPayment(sessionId) : { ok: false as const, reason: "" };
  const status = refund.ok ? PaymentStatus.REFUNDED : PaymentStatus.SUCCEEDED;
  const message = refund.ok
    ? "Payment received after the order was cancelled. It was refunded."
    : "Payment received after the order was cancelled. Refund it in the Stripe dashboard.";
  return db.$transaction(async (tx) => {
    const updated = await tx.payment.updateMany({
      where: { providerRef: sessionId, status: { notIn: [PaymentStatus.REFUNDED, status] } },
      data: { status },
    });
    if (updated.count === 0) return false;
    await tx.orderEvent.create({ data: { orderId, type: "payment", message } });
    return true;
  }, TRANSACTION_OPTIONS);
}

async function recordPaid(event: SessionEvent, order: { id: string; number: string }): Promise<PaymentEventOutcome> {
  const result = await applyOrderTransition({
    orderId: order.id,
    status: OrderStatus.PAID,
    isPaymentSettledExternally: true,
    payment: { method: STRIPE_PAYMENT_METHOD },
  });
  // Thrown, so the route answers 500 and Stripe delivers the event again later.
  if (!result.ok) throw new Error(`Order ${order.number} could not be marked as paid: ${result.error.message}`);
  if (result.data.changed) {
    await clearPurchasedLines(event.cartId, order.id);
    await sendOrderConfirmation(order.id);
  }
  return { orderNumber: order.number, changed: result.data.changed, restockedProductSlugs: [] };
}

async function recordUnpaid(event: SessionEvent, order: { id: string; number: string }): Promise<PaymentEventOutcome> {
  const reason = event.kind === "failed" ? FAILURE_REASONS.failed : FAILURE_REASONS.expired;
  const result = await applyOrderTransition({
    orderId: order.id,
    status: OrderStatus.CANCELLED,
    hasPaymentFailed: event.kind === "failed",
    isPaymentSettledExternally: true,
    payment: { failureReason: reason },
  });
  if (!result.ok) throw new Error(`Order ${order.number} could not be cancelled: ${result.error.message}`);
  const { changed, restockedProductSlugs } = result.data;
  return { orderNumber: order.number, changed, restockedProductSlugs };
}

/**
 * A full refund reported by Stripe. Stripe names the PaymentIntent; the store keeps the Checkout Session
 * id, so Stripe is asked which session created it (the order id in the metadata only cross-checks).
 */
async function recordRefund(event: RefundEvent): Promise<PaymentEventOutcome> {
  const sessionId = await findStripeCheckoutSessionId(event.paymentIntentId);
  const payment = sessionId
    ? await db.payment.findUnique({
        where: { providerRef: sessionId },
        select: { id: true, order: { select: { id: true, number: true } } },
      })
    : null;
  if (!payment || (event.orderId !== null && event.orderId !== payment.order.id)) {
    console.warn("[checkout] A Stripe refund names a payment this store does not know.", { kind: event.kind });
    return NOTHING_CHANGED;
  }
  const changed = await recordProviderRefund({ orderId: payment.order.id, paymentId: payment.id });
  return { orderNumber: payment.order.number, changed, restockedProductSlugs: [] };
}

/**
 * Apply a verified Stripe event to its order (called by the webhook route).
 * - paid: the order becomes PAID, its lines leave the cart, the confirmation email goes out.
 * - failed / expired: an order still awaiting payment is cancelled, which restocks it.
 * - refunded (in full, by this store or in the Stripe dashboard): the payment is recorded as refunded,
 *   once. This is what records a refund whose order change could not be written at the time.
 * - processing (a delayed payment method) and unrelated events change nothing.
 * Repeated deliveries are harmless. Throws on unexpected failures so Stripe retries.
 */
export async function handleStripePaymentEvent(event: StripePaymentEvent): Promise<PaymentEventOutcome> {
  if (event.kind === "ignored" || event.kind === "processing") return NOTHING_CHANGED;
  await io();
  if (event.kind === "refunded") return recordRefund(event);
  const payment = await findSessionOrder(event);
  if (!payment) {
    console.warn("[checkout] A Stripe event names a Checkout Session this store does not know.", { kind: event.kind });
    return NOTHING_CHANGED;
  }
  const { order } = payment;
  // Only an order still awaiting payment moves; anything later was already decided (by an earlier
  // delivery of this event, or by staff), and refusing it would make Stripe retry for days.
  if (order.status === OrderStatus.PENDING) {
    return event.kind === "paid" ? recordPaid(event, order) : recordUnpaid(event, order);
  }
  const isRefundDue =
    event.kind === "paid" && order.status === OrderStatus.CANCELLED && payment.status !== PaymentStatus.REFUNDED;
  const changed = isRefundDue && (await refundLatePayment(order.id, event.sessionId));
  return { orderNumber: order.number, changed, restockedProductSlugs: [] };
}
