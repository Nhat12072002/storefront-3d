import "server-only";

import { io } from "next/cache";
import type { z } from "zod";

import { canCustomerCancel } from "@/domain/orders";
import { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { toFieldErrors } from "@/lib/validation/address";
import { cancelOrderSchema } from "@/lib/validation/order";
import type { SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";
import type { OrderDetailDTO } from "@/types/order";

import { loadOrderDetail } from "./queries";
import { applyOrderTransition } from "./transition";

export type CancelOrderRequest = z.input<typeof cancelOrderSchema>;

export interface CustomerCancellation {
  /** The order as the customer sees it. */
  order: OrderDetailDTO;
  /** Products whose units went back on the shelf: expire `productTags(slug)` for each. */
  restockedProductSlugs: string[];
}

const ORDER_NOT_FOUND_MESSAGE = "We could not find this order in your account.";
const TOO_LATE_MESSAGE =
  "This order is already being packed, so it can no longer be cancelled online. Contact us and we will help.";

function cancelledMessage(order: OrderDetailDTO): string {
  const isRefunded = order.paymentStatus === PaymentStatus.REFUNDED && !order.isDemoPayment;
  return isRefunded
    ? `Order ${order.number} is cancelled. The payment will go back to the card you paid with.`
    : `Order ${order.number} is cancelled.`;
}

/**
 * The signed-in customer cancels one of their own orders, while it awaits payment or is paid and
 * nothing is packed yet (`canCustomerCancel`). Someone else's order answers like a missing one.
 */
export async function cancelOrderForCustomer(
  user: SessionUser,
  input: CancelOrderRequest,
): Promise<ActionResult<CustomerCancellation>> {
  const parsed = cancelOrderSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", ORDER_NOT_FOUND_MESSAGE, toFieldErrors(parsed.error));
  await io();

  const order = await db.order.findUnique({
    where: { number: parsed.data.orderNumber },
    select: { id: true, userId: true, status: true, fulfillmentStatus: true },
  });
  if (!order || order.userId !== user.id) return fail("NOT_FOUND", ORDER_NOT_FOUND_MESSAGE);
  if (!canCustomerCancel(order)) return fail("CONFLICT", TOO_LATE_MESSAGE);

  const result = await applyOrderTransition({ orderId: order.id, status: OrderStatus.CANCELLED });
  if (!result.ok) return result;
  const detail = await loadOrderDetail(order.id, "customer");
  if (!detail) return fail("NOT_FOUND", ORDER_NOT_FOUND_MESSAGE);
  return ok({ order: detail, restockedProductSlugs: result.data.restockedProductSlugs }, cancelledMessage(detail));
}
