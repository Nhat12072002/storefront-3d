"use server";

import { updateTag } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import { toFieldErrors } from "@/lib/validation/address";
import { cancelOrderSchema, trackOrderSchema } from "@/lib/validation/order";
import { CacheTags, productTags } from "@/server/cache-tags";
import { cancelOrderForCustomer, trackOrder, type CancelOrderRequest } from "@/server/orders";
import { fail, ok, type ActionResult, type FormState } from "@/types/action";
import type { OrderDetailDTO, OrderTrackingDTO } from "@/types/order";

function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Order tracking form for `useActionState`: fields `orderNumber` and `email`. Works for guests and
 * customers alike. Rate limited; an unknown number and a wrong email get the same message.
 */
export async function trackOrderAction(
  _previousState: FormState<OrderTrackingDTO>,
  formData: FormData,
): Promise<FormState<OrderTrackingDTO>> {
  const values = { orderNumber: readText(formData, "orderNumber"), email: readText(formData, "email") };
  const parsed = trackOrderSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors = toFieldErrors(parsed.error);
    return { status: "error", message: "Check the order number and email address.", fieldErrors, values };
  }
  const result = await trackOrder(values);
  if (!result.ok) {
    const { message, fieldErrors } = result.error;
    return { status: "error", message, fieldErrors, values };
  }
  return { status: "success", data: result.data, values };
}

/**
 * The signed-in customer cancels one of their orders while nothing is packed yet. A paid order is
 * refunded through the provider that took the payment; the stock goes back on the shelf.
 */
export async function cancelOrderAction(input: CancelOrderRequest): Promise<ActionResult<OrderDetailDTO>> {
  const parsed = cancelOrderSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Choose an order to cancel.", toFieldErrors(parsed.error));
  const user = await getCurrentUser();
  if (!user) return fail("UNAUTHENTICATED", "Sign in to cancel an order.");

  const result = await cancelOrderForCustomer(user, parsed.data);
  if (!result.ok) return result;
  updateTag(CacheTags.orders);
  for (const slug of result.data.restockedProductSlugs) productTags(slug).forEach((tag) => updateTag(tag));
  return ok(result.data.order, result.message);
}
