import "server-only";

import type Stripe from "stripe";

import { STORE } from "@/config/store";
import type { PaymentModeDTO } from "@/types/order";

import { getStripeClient, isStripeTestKey } from "./stripe-client";
import type { PaymentOperationResult, PaymentProvider, PaymentRequest, PaymentStartResult } from "./types";

/**
 * Stripe provider: Stripe Checkout (a Stripe-hosted payment page), so the store never sees card data
 * and needs no Stripe.js. The order is charged as one line holding its grand total, which keeps the
 * amount Stripe collects identical to the total our pricing rules computed (discounts, shipping, tax).
 * The outcome arrives through the webhook (src/app/api/webhooks/stripe/route.ts).
 */
export const STRIPE_PAYMENT_METHOD = "card";

/**
 * Stock is held for an unpaid order until its Checkout Session expires. Stripe accepts 30 minutes at
 * the earliest; one more minute keeps the request valid despite clock skew.
 */
const CHECKOUT_SESSION_LIFETIME_SECONDS = 31 * 60;
const MILLISECONDS_PER_SECOND = 1000;

const SESSION_STATUS_OPEN = "open";
const SESSION_STATUS_COMPLETE = "complete";

function stripeMode(isTestMode: boolean): PaymentModeDTO {
  return isTestMode
    ? {
        provider: "STRIPE",
        isTestMode: true,
        label: "Card payment — Stripe test mode",
        description:
          "You will pay on a Stripe page. Test mode: no real money moves. Use the card number 4242 4242 4242 4242 with any future date and any CVC.",
      }
    : {
        provider: "STRIPE",
        isTestMode: false,
        label: "Card payment",
        description: "You will pay on a secure Stripe page and come back here once the payment is done.",
      };
}

async function startCheckoutSession(stripe: Stripe, request: PaymentRequest): Promise<PaymentStartResult> {
  const expiresAt = Math.floor(Date.now() / MILLISECONDS_PER_SECOND) + CHECKOUT_SESSION_LIFETIME_SECONDS;
  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      customer_email: request.email,
      client_reference_id: request.orderId,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: request.currency.toLowerCase(),
            unit_amount: request.amount,
            product_data: { name: `${STORE.name} order ${request.orderNumber}` },
          },
        },
      ],
      metadata: request.metadata,
      payment_intent_data: { metadata: request.metadata },
      success_url: request.successUrl,
      cancel_url: request.cancelUrl,
      expires_at: expiresAt,
    },
    // A retried request for the same order returns the same session instead of opening a second one.
    { idempotencyKey: `checkout-session:${request.orderId}` },
  );
  if (!session.url) throw new Error(`Stripe returned Checkout Session ${session.id} without a payment page URL.`);
  return { kind: "redirect", reference: session.id, method: STRIPE_PAYMENT_METHOD, redirectUrl: session.url };
}

function paymentIntentId(session: Stripe.Checkout.Session): string | null {
  const intent = session.payment_intent;
  if (!intent) return null;
  return typeof intent === "string" ? intent : intent.id;
}

async function refundCheckoutSession(stripe: Stripe, sessionId: string): Promise<PaymentOperationResult> {
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const intentId = paymentIntentId(session);
    if (!intentId) return { ok: false, reason: "Stripe has no payment for this order, so there is nothing to refund." };
    await stripe.refunds.create({ payment_intent: intentId }, { idempotencyKey: `refund:${sessionId}` });
    return { ok: true };
  } catch (error) {
    console.error("[payments] Stripe refund failed.", { sessionId, error });
    return { ok: false, reason: "Stripe could not refund this payment. Try again, or refund it in the Stripe dashboard." };
  }
}

async function expireCheckoutSession(stripe: Stripe, sessionId: string): Promise<PaymentOperationResult> {
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.status === SESSION_STATUS_OPEN) {
      await stripe.checkout.sessions.expire(sessionId);
      return { ok: true };
    }
    if (session.status === SESSION_STATUS_COMPLETE && session.payment_status === "paid") {
      return {
        ok: false,
        reason:
          "This order has just been paid, so its payment can no longer be stopped. Once the payment is recorded, " +
          "cancelling the order refunds it.",
      };
    }
    return { ok: true };
  } catch (error) {
    console.error("[payments] Stripe Checkout Session could not be expired.", { sessionId, error });
    return { ok: false, reason: "Stripe could not close the payment page of this order. Try again in a moment." };
  }
}

/**
 * The Checkout Session that created a PaymentIntent (the store keeps Checkout Session ids as payment
 * references), or null when no session did. Errors propagate: the webhook answers 500 and Stripe
 * delivers the event again.
 */
export async function findCheckoutSessionId(stripe: Stripe, paymentIntentId: string): Promise<string | null> {
  const sessions = await stripe.checkout.sessions.list({ payment_intent: paymentIntentId, limit: 1 });
  return sessions.data[0]?.id ?? null;
}

/** Build the provider for a secret key (see getPaymentProvider in ./index.ts). */
export function createStripePaymentProvider(secretKey: string): PaymentProvider {
  const stripe = getStripeClient(secretKey);
  const mode = stripeMode(isStripeTestKey(secretKey));
  return {
    kind: "STRIPE",
    getMode: () => mode,
    startPayment: (request) => startCheckoutSession(stripe, request),
    refundPayment: (reference) => refundCheckoutSession(stripe, reference),
    voidPayment: (reference) => expireCheckoutSession(stripe, reference),
  };
}
