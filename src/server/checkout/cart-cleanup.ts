import "server-only";

import { db } from "@/lib/db";

/**
 * Take what an order bought out of the cart it came from: its lines, and its code when the cart still
 * holds the same one. Anything added to the cart since (another tab) stays. Runs once the order is
 * confirmed: right away for the demo provider, from the webhook for Stripe, so a shopper who abandons
 * the payment page comes back to their cart.
 */
export async function clearPurchasedLines(cartId: string | null, orderId: string): Promise<void> {
  if (!cartId) return;
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { couponCode: true, items: { select: { variantId: true } } },
  });
  if (!order) return;
  const variantIds = order.items.flatMap((item) => (item.variantId ? [item.variantId] : []));
  await db.$transaction([
    db.cartItem.deleteMany({ where: { cartId, variantId: { in: variantIds } } }),
    ...(order.couponCode
      ? [db.cart.updateMany({ where: { id: cartId, couponCode: order.couponCode }, data: { couponCode: null } })]
      : []),
  ]);
}
