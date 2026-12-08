import "server-only";

import { routes } from "@/config/routes";
import { sendEmail } from "@/lib/email";
import { renderOrderConfirmationEmail } from "@/lib/email/templates/order-confirmation";
import { loadOrderTracking } from "@/server/orders";

/**
 * Email the customer that their order is confirmed (paid, or confirmed by the demo provider).
 * A failure to send is logged, never thrown: the order stands either way, and the customer can
 * always find it in their account or through order tracking.
 */
export async function sendOrderConfirmation(orderId: string): Promise<void> {
  const tracking = await loadOrderTracking({ id: orderId }, "customer");
  if (!tracking) return;
  const { order, etaLabel } = tracking;
  const email = renderOrderConfirmationEmail({
    orderNumber: order.number,
    firstName: order.shippingAddress.firstName,
    items: order.items,
    currency: order.currency,
    subtotal: order.subtotal,
    discountTotal: order.discountTotal,
    couponCode: order.couponCode,
    shippingMethodName: order.shippingMethodName,
    shippingTotal: order.shippingTotal,
    taxTotal: order.taxTotal,
    grandTotal: order.grandTotal,
    shippingAddress: order.shippingAddress,
    etaLabel,
    isDemoPayment: order.isDemoPayment,
    orderUrl: order.userId ? routes.accountOrder(order.number) : routes.trackOrder(),
  });
  try {
    await sendEmail({ to: order.email, subject: email.subject, text: email.text, html: email.html });
  } catch (error) {
    // The order number identifies the message in the logs; the address stays out of them.
    console.error("[checkout] The order confirmation email could not be sent.", { orderNumber: order.number, error });
  }
}
