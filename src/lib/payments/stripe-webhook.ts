import "server-only";

import Stripe from "stripe";

/**
 * Stripe webhook verification and translation. The route handler passes the raw body and the
 * `stripe-signature` header; anything that is not a genuine Stripe event fails verification.
 * Checkout Session events decide orders; `charge.refunded` records refunds, whether this store made
 * them or staff refunded in the Stripe dashboard. Every other type is reported as ignored.
 */

/** Metadata keys the checkout puts on every Checkout Session (see src/server/checkout). */
export const STRIPE_METADATA_KEYS = { orderId: "orderId", orderNumber: "orderNumber", cartId: "cartId" } as const;

interface SessionFacts {
  /** Checkout Session id: the Payment.providerRef of the order. */
  sessionId: string;
  orderId: string | null;
  cartId: string | null;
}

export type StripePaymentEvent =
  /** The money is collected. */
  | ({ kind: "paid" } & SessionFacts)
  /** The shopper finished the page, but the payment method settles later (bank debits). */
  | ({ kind: "processing" } & SessionFacts)
  /** A delayed payment failed. */
  | ({ kind: "failed" } & SessionFacts)
  /** The payment page expired unpaid. */
  | ({ kind: "expired" } & SessionFacts)
  /**
   * The payment was refunded in full. Stripe sends this however the refund was made, and keeps sending
   * it until the store answers 200, so a refund whose recording failed is recorded on a later delivery.
   */
  | { kind: "refunded"; paymentIntentId: string; orderId: string | null }
  | { kind: "ignored"; type: string };

function metadataValue(session: Stripe.Checkout.Session, key: string): string | null {
  const value = session.metadata?.[key];
  return value ? value : null;
}

function sessionFacts(session: Stripe.Checkout.Session): SessionFacts {
  return {
    sessionId: session.id,
    orderId: metadataValue(session, STRIPE_METADATA_KEYS.orderId) ?? session.client_reference_id,
    cartId: metadataValue(session, STRIPE_METADATA_KEYS.cartId),
  };
}

function chargePaymentIntentId(charge: Stripe.Charge): string | null {
  const intent = charge.payment_intent;
  if (!intent) return null;
  return typeof intent === "string" ? intent : intent.id;
}

function isCollected(session: Stripe.Checkout.Session): boolean {
  return session.payment_status === "paid" || session.payment_status === "no_payment_required";
}

/** Map a verified event to what it means for an order. */
export function toStripePaymentEvent(event: Stripe.Event): StripePaymentEvent {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      return { kind: isCollected(session) ? "paid" : "processing", ...sessionFacts(session) };
    }
    case "checkout.session.async_payment_succeeded":
      return { kind: "paid", ...sessionFacts(event.data.object) };
    case "checkout.session.async_payment_failed":
      return { kind: "failed", ...sessionFacts(event.data.object) };
    case "checkout.session.expired":
      return { kind: "expired", ...sessionFacts(event.data.object) };
    case "charge.refunded": {
      const charge = event.data.object;
      const paymentIntentId = chargePaymentIntentId(charge);
      // A partial refund (made in the dashboard: the store only refunds in full) leaves the payment
      // collected, so the order has nothing to record.
      if (!charge.refunded || !paymentIntentId) return { kind: "ignored", type: event.type };
      const orderId = charge.metadata?.[STRIPE_METADATA_KEYS.orderId];
      return { kind: "refunded", paymentIntentId, orderId: orderId ? orderId : null };
    }
    default:
      return { kind: "ignored", type: event.type };
  }
}

/**
 * Verify the signature with the webhook secret and translate the event. Throws
 * `Stripe.errors.StripeSignatureVerificationError` when the payload or signature is not genuine
 * (or too old: Stripe's default tolerance of five minutes applies).
 */
export function parseStripeWebhook(payload: string, signature: string, webhookSecret: string): StripePaymentEvent {
  const event = Stripe.webhooks.constructEvent(payload, signature, webhookSecret);
  return toStripePaymentEvent(event);
}
