import "server-only";

import { routes } from "@/config/routes";
import { SITE_URL } from "@/config/store";
import { OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import {
  STRIPE_METADATA_KEYS,
  type PaymentProvider,
  type PaymentRequest,
  type PaymentStartResult,
} from "@/lib/payments";
import { applyOrderTransition } from "@/server/orders";
import { fail, ok, type ActionResult } from "@/types/action";
import type { PlaceOrderOutcome } from "@/types/order";

import { clearPurchasedLines } from "./cart-cleanup";
import { rememberPlacedOrder } from "./confirmation";
import { sendOrderConfirmation } from "./confirmation-email";
import type { OrderDraft } from "./order-draft";
import type { CreatedOrder } from "./order-transaction";

/** What placing an order returns to the action: the outcome for the browser, the tags to expire. */
export interface PlacedOrder {
  outcome: PlaceOrderOutcome;
  /** Products whose stock changed: expire `productTags(slug)` for each. */
  productSlugs: string[];
}

const PROVIDER_DOWN_MESSAGE =
  "We could not reach the payment provider, so the order was not placed. " +
  "Your cart is unchanged. Try again in a moment.";

function paymentRequestFor(order: CreatedOrder, draft: OrderDraft): PaymentRequest {
  return {
    orderId: order.id,
    orderNumber: order.number,
    amount: draft.grandTotal,
    currency: draft.currency,
    email: draft.email,
    successUrl: `${SITE_URL}${routes.checkoutSuccess(order.number)}`,
    cancelUrl: `${SITE_URL}${routes.checkout()}`,
    metadata: {
      [STRIPE_METADATA_KEYS.orderId]: order.id,
      [STRIPE_METADATA_KEYS.orderNumber]: order.number,
      [STRIPE_METADATA_KEYS.cartId]: draft.cartId,
    },
  };
}

/** The payment never happened: cancel the order, which puts the stock and the coupon back. */
async function abandonOrder(orderId: string, failureReason: string): Promise<void> {
  const cancelled = await applyOrderTransition({
    orderId,
    status: OrderStatus.CANCELLED,
    hasPaymentFailed: true,
    isPaymentSettledExternally: true,
    payment: { failureReason },
  });
  if (!cancelled.ok) {
    console.error("[checkout] An unpaid order could not be cancelled.", { orderId, error: cancelled.error });
  }
}

async function startPayment(
  provider: PaymentProvider,
  request: PaymentRequest,
): Promise<PaymentStartResult | null> {
  try {
    return await provider.startPayment(request);
  } catch (error) {
    console.error("[checkout] The payment could not be started.", { orderNumber: request.orderNumber, error });
    return null;
  }
}

/** The demo provider confirmed the order on the spot: record the payment and finish the purchase. */
async function confirmCapturedOrder(order: CreatedOrder, draft: OrderDraft, method: string): Promise<void> {
  const paid = await applyOrderTransition({
    orderId: order.id,
    status: OrderStatus.PAID,
    isPaymentSettledExternally: true,
    payment: { method },
  });
  if (!paid.ok) {
    console.error("[checkout] A captured payment could not be recorded.", { orderId: order.id, error: paid.error });
  }
  await clearPurchasedLines(draft.cartId, order.id);
  await sendOrderConfirmation(order.id);
}

/**
 * Collect the payment of an order that was just created (PENDING, stock taken).
 * - captured (demo): the order becomes PAID, the cart is cleared, the confirmation email goes out.
 * - redirect (Stripe): the order stays PENDING until the webhook reports the payment; the cart stays.
 * - declined, or the provider cannot be reached: the order is cancelled and the cart is untouched.
 */
export async function collectPayment(
  provider: PaymentProvider,
  order: CreatedOrder,
  draft: OrderDraft,
): Promise<ActionResult<PlacedOrder>> {
  const started = await startPayment(provider, paymentRequestFor(order, draft));
  if (!started) {
    await abandonOrder(order.id, "The payment provider could not be reached.");
    return fail("PAYMENT_FAILED", PROVIDER_DOWN_MESSAGE);
  }
  await db.payment.update({
    where: { id: order.paymentId },
    data: { providerRef: started.reference, method: started.method },
  });
  if (started.kind === "declined") {
    await abandonOrder(order.id, started.reason);
    return fail("PAYMENT_FAILED", `${started.reason} Your cart is unchanged.`);
  }

  await rememberPlacedOrder(order.number);
  const productSlugs = [...new Set(draft.lines.map((line) => line.productSlug))];
  if (started.kind === "redirect") {
    const redirect: PlaceOrderOutcome = {
      kind: "redirect",
      orderNumber: order.number,
      redirectUrl: started.redirectUrl,
    };
    return ok({ outcome: redirect, productSlugs });
  }
  await confirmCapturedOrder(order, draft, started.method);
  const confirmed: PlaceOrderOutcome = {
    kind: "confirmed",
    orderNumber: order.number,
    confirmationPath: routes.checkoutSuccess(order.number),
  };
  return ok({ outcome: confirmed, productSlugs }, `Order ${order.number} is placed.`);
}
