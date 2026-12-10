import "server-only";

import { io } from "next/cache";
import type { z } from "zod";

import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { toFieldErrors } from "@/lib/validation/address";
import { trackOrderSchema } from "@/lib/validation/order";
import { getRateLimitMessage } from "@/server/engagement";
import { fail, ok, type ActionResult } from "@/types/action";
import type { OrderTrackingDTO } from "@/types/order";

import { toOrderTrackingDTO } from "./mappers";
import { loadOrderRow } from "./queries";

export type TrackOrderRequest = z.input<typeof trackOrderSchema>;

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

/**
 * Guessing budget of the public lookup. Per address, so one visitor cannot sweep order numbers; per
 * order number, so a known number cannot be paired with guessed email addresses from many addresses.
 */
export const TRACK_ORDER_RATE_LIMITS = {
  perClient: { limit: 10, windowMs: FIFTEEN_MINUTES_MS },
  perOrder: { limit: 5, windowMs: FIFTEEN_MINUTES_MS },
} as const;

/** One message for "no such order" and "wrong email", so the form never confirms that an order exists. */
export const TRACK_ORDER_NOT_FOUND_MESSAGE =
  "We could not find an order with that number and email address. Check both and try again.";

/** Fails closed like the sign-in limits: this budget is what stops order numbers from being guessed. */
async function checkBudget(clientIp: string, orderNumber: string): Promise<ReturnType<typeof fail> | null> {
  const byClient = await rateLimit(`track-order:ip:${clientIp}`, TRACK_ORDER_RATE_LIMITS.perClient);
  if (!byClient.ok) return fail("RATE_LIMITED", getRateLimitMessage(byClient.retryAfterMs));
  const byOrder = await rateLimit(`track-order:number:${orderNumber}`, TRACK_ORDER_RATE_LIMITS.perOrder);
  return byOrder.ok ? null : fail("RATE_LIMITED", getRateLimitMessage(byOrder.retryAfterMs));
}

/**
 * Public order lookup by order number and the email address it was placed with (guests and
 * customers alike). Rate limited; never reveals whether an order number exists.
 */
export async function trackOrder(input: TrackOrderRequest): Promise<ActionResult<OrderTrackingDTO>> {
  const parsed = trackOrderSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION", "Check the order number and email address.", toFieldErrors(parsed.error));
  }
  await io();
  const { orderNumber, email } = parsed.data;
  const overBudget = await checkBudget(await getClientIp(), orderNumber);
  if (overBudget) return overBudget;

  const row = await loadOrderRow({ number: orderNumber });
  if (!row || row.email !== email) return fail("NOT_FOUND", TRACK_ORDER_NOT_FOUND_MESSAGE);
  return ok(toOrderTrackingDTO(row, "customer"));
}
