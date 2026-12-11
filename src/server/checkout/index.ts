import "server-only";

/**
 * Checkout service: the checkout page's data, placing an order (re-priced on the server, stock taken in
 * one transaction, payment through src/lib/payments), the confirmation page's order and the Stripe
 * webhook's effect on orders.
 *
 * Reads are request-time and never cached: render them inside `<Suspense>`. `placeOrder` may set
 * cookies, so call it from a Server Action only.
 */
export { getCheckoutContext, getPlacedOrder } from "./context";
export { placeOrder, PLACE_ORDER_RATE_LIMIT } from "./place-order";
export type { PlacedOrder } from "./payment-flow";
export { handleStripePaymentEvent, type PaymentEventOutcome } from "./stripe-events";
export { forgetPlacedOrder, ORDER_CONFIRMATION_COOKIE } from "./confirmation";
