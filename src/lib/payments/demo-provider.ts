import "server-only";

import type { PaymentModeDTO } from "@/types/order";

import type { PaymentProvider, PaymentRequest, PaymentStartResult } from "./types";

/**
 * Demo provider, used whenever Stripe is not configured. It collects no card data and moves no money:
 * an order is confirmed as soon as it is placed, and the checkout says so on screen.
 *
 * Simulated decline: an email address whose local part contains DEMO_DECLINE_EMAIL_TAG (for example
 * "listener+decline@sotto.example") is always declined. It is deterministic, so tests and people
 * trying the store can exercise the failed-payment path on purpose.
 */
export const DEMO_DECLINE_EMAIL_TAG = "+decline";

/** Value stored in Payment.method for demo payments. */
export const DEMO_PAYMENT_METHOD = "demo";

/** Prefix of Payment.providerRef for demo payments; the order number makes the reference unique. */
const DEMO_REFERENCE_PREFIX = "demo_";

const DECLINE_REASON =
  `The demo payment was declined because the email address contains "${DEMO_DECLINE_EMAIL_TAG}". ` +
  "Use another email address to place the order.";

const DEMO_MODE: PaymentModeDTO = {
  provider: "DEMO",
  isTestMode: true,
  label: "Demo — no payment is taken",
  description:
    "This is a demo store. You are not asked for card details and no money moves: the order is confirmed as soon as you place it.",
};

/** True for an address that triggers the simulated decline. */
export function isDemoDeclineEmail(email: string): boolean {
  const separatorIndex = email.lastIndexOf("@");
  const localPart = separatorIndex > 0 ? email.slice(0, separatorIndex) : email;
  return localPart.toLowerCase().includes(DEMO_DECLINE_EMAIL_TAG);
}

async function startDemoPayment(request: PaymentRequest): Promise<PaymentStartResult> {
  const reference = `${DEMO_REFERENCE_PREFIX}${request.orderNumber}`;
  if (isDemoDeclineEmail(request.email)) {
    return { kind: "declined", reference, method: DEMO_PAYMENT_METHOD, reason: DECLINE_REASON };
  }
  return { kind: "captured", reference, method: DEMO_PAYMENT_METHOD };
}

export const demoPaymentProvider: PaymentProvider = {
  kind: "DEMO",
  getMode: () => DEMO_MODE,
  startPayment: startDemoPayment,
  // No money moved, so there is nothing to give back or to stop.
  refundPayment: async () => ({ ok: true }),
  voidPayment: async () => ({ ok: true }),
};
