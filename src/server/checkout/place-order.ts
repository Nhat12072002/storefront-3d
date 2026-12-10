import "server-only";

import { io } from "next/cache";

import { getPaymentProvider } from "@/lib/payments";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { toFieldErrors } from "@/lib/validation/address";
import { placeOrderSchema, type PlaceOrderInput } from "@/lib/validation/checkout";
import { findVisitorCart, loadCartView, settleCart } from "@/server/cart";
import { getRateLimitMessage } from "@/server/engagement";
import type { SessionUser } from "@/types/account";
import { fail, type ActionResult } from "@/types/action";

import { draftOrder, selectionFor } from "./order-draft";
import { CheckoutRejection, createOrder } from "./order-transaction";
import { collectPayment, type PlacedOrder } from "./payment-flow";

const TEN_MINUTES_MS = 10 * 60 * 1000;

/**
 * Orders per address and window. Every placed order holds stock until it is paid or cancelled, so an
 * unbounded number of unpaid orders could empty the shelves.
 */
export const PLACE_ORDER_RATE_LIMIT = { limit: 10, windowMs: TEN_MINUTES_MS } as const;

const INVALID_FORM_MESSAGE = "Check the highlighted fields and try again.";

/**
 * Place an order from the visitor's cart (guests and signed-in customers; a signed-in customer's order
 * is linked to their account).
 *
 * 1. Validate the form and re-price the cart on the server for the address and method chosen.
 * 2. Refuse when the cart cannot be ordered as it stands (empty, sold out, code no longer valid) or when
 *    `expectedTotal` (the total the shopper was shown) differs from the total computed now.
 * 3. In one transaction: take the stock with conditional decrements (no overselling under concurrency),
 *    count the coupon redemption, create the order, its items, its first event and its payment.
 * 4. Collect the payment (see `collectPayment`): confirmed now (demo), or a hosted page to redirect to.
 */
export async function placeOrder(user: SessionUser | null, input: PlaceOrderInput): Promise<ActionResult<PlacedOrder>> {
  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", INVALID_FORM_MESSAGE, toFieldErrors(parsed.error));
  await io();
  // Fails open: a fault in the limiter alone must not stop sales (see src/lib/rate-limit).
  const clientIp = await getClientIp();
  const budget = await rateLimit(`place-order:ip:${clientIp}`, { ...PLACE_ORDER_RATE_LIMIT, failOpen: true });
  if (!budget.ok) return fail("RATE_LIMITED", getRateLimitMessage(budget.retryAfterMs));

  const cart = await findVisitorCart(user);
  const view = await loadCartView(cart, { user, email: parsed.data.email, selection: selectionFor(parsed.data) });
  const drafted = draftOrder(view, parsed.data, { cartId: cart?.id ?? null, userId: user?.id ?? null });
  if (!drafted.ok) {
    // Write back what changed (lowered quantities, a code that can never apply) so the cart shows it.
    await settleCart(cart, user);
    return drafted;
  }

  const provider = getPaymentProvider();
  try {
    const order = await createOrder(drafted.data, provider.kind);
    return await collectPayment(provider, order, drafted.data);
  } catch (error) {
    if (!(error instanceof CheckoutRejection)) throw error;
    await settleCart(cart, user);
    return fail(error.code, error.message);
  }
}
