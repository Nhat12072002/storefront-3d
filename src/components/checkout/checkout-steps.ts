/**
 * The sections of the checkout form, in order. The id is the anchor the step index links to; the
 * number shown beside each section is its position here, from 1.
 */
export const CHECKOUT_STEPS = {
  contact: { id: "checkout-contact", title: "Contact", short: "Contact" },
  delivery: { id: "checkout-delivery", title: "Delivery address", short: "Delivery" },
  shipping: { id: "checkout-shipping", title: "Shipping method", short: "Shipping" },
  payment: { id: "checkout-payment", title: "Payment", short: "Payment" },
  review: { id: "checkout-review", title: "Review and place order", short: "Review" },
} as const;

export type CheckoutStepKey = keyof typeof CHECKOUT_STEPS;

export const CHECKOUT_STEP_ORDER: readonly CheckoutStepKey[] = ["contact", "delivery", "shipping", "payment", "review"];

/** Id of a step's number: the receiver the progress line of the step before it inks. */
export function stepNumberId(key: CheckoutStepKey): string {
  return `${CHECKOUT_STEPS[key].id}-number`;
}

/** Position of a step, from 1. */
export function stepIndex(key: CheckoutStepKey): number {
  return CHECKOUT_STEP_ORDER.indexOf(key) + 1;
}

/** The step after `key`, or null for the last one. */
export function nextStep(key: CheckoutStepKey): CheckoutStepKey | null {
  return CHECKOUT_STEP_ORDER[CHECKOUT_STEP_ORDER.indexOf(key) + 1] ?? null;
}
