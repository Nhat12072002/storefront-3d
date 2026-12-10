import "server-only";

/**
 * Payments entry point.
 *
 * - `getPaymentProvider()` picks the provider for a new checkout from the environment, on every call:
 *   Stripe Checkout when STRIPE_SECRET_KEY is set, the clearly labelled demo provider otherwise.
 * - `getPaymentProviderFor(kind)` returns the provider that handled an existing payment, because a
 *   refund or a void must go back to the provider that took the money.
 * - `parseStripeWebhook()` verifies and translates Stripe webhook events, and
 *   `findStripeCheckoutSessionId()` matches a refunded PaymentIntent to its Checkout Session.
 */
import type { PaymentModeDTO } from "@/types/order";

import { demoPaymentProvider } from "./demo-provider";
import { getStripeClient, readStripeSecretKey } from "./stripe-client";
import { createStripePaymentProvider, findCheckoutSessionId } from "./stripe-provider";
import type { PaymentProvider, PaymentProviderKind } from "./types";

export type {
  PaymentOperationResult,
  PaymentProvider,
  PaymentProviderKind,
  PaymentRequest,
  PaymentStartResult,
} from "./types";
export { DEMO_DECLINE_EMAIL_TAG, DEMO_PAYMENT_METHOD, isDemoDeclineEmail } from "./demo-provider";
export { STRIPE_PAYMENT_METHOD } from "./stripe-provider";
export { readStripeWebhookSecret } from "./stripe-client";
export { STRIPE_METADATA_KEYS, parseStripeWebhook, toStripePaymentEvent } from "./stripe-webhook";
export type { StripePaymentEvent } from "./stripe-webhook";

/** The provider a new checkout uses. */
export function getPaymentProvider(): PaymentProvider {
  const secretKey = readStripeSecretKey();
  return secretKey ? createStripePaymentProvider(secretKey) : demoPaymentProvider;
}

/**
 * The provider that handled an existing payment, or null when it is not configured any more (a Stripe
 * payment after STRIPE_SECRET_KEY was removed): such a payment cannot be refunded or voided from here.
 */
export function getPaymentProviderFor(kind: PaymentProviderKind): PaymentProvider | null {
  if (kind === "DEMO") return demoPaymentProvider;
  const secretKey = readStripeSecretKey();
  return secretKey ? createStripePaymentProvider(secretKey) : null;
}

/**
 * The Checkout Session (the payment's `providerRef`) behind a Stripe PaymentIntent, asked from Stripe.
 * Throws while STRIPE_SECRET_KEY is missing, so a refund webhook is answered 500 and delivered again
 * once the key is back, instead of being dropped.
 */
export async function findStripeCheckoutSessionId(paymentIntentId: string): Promise<string | null> {
  const secretKey = readStripeSecretKey();
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not set, so a Stripe refund cannot be matched to its order.");
  return findCheckoutSessionId(getStripeClient(secretKey), paymentIntentId);
}

/** Labels for the payment step of the checkout page. */
export function getPaymentMode(): PaymentModeDTO {
  return getPaymentProvider().getMode();
}
