import "server-only";

import { io } from "next/cache";

import { planOrderTransition, type PaymentEffect, type TransitionPlan } from "@/domain/orders";
import type { FulfillmentStatus, OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { getPaymentProviderFor, type PaymentOperationResult } from "@/lib/payments";
import { fail, ok, type ActionResult } from "@/types/action";
import type { OrderDetailDTO } from "@/types/order";

import { NOTE_EVENT_TYPE } from "./mappers";
import { loadOrderDetail } from "./queries";
import {
  StaleOrderError,
  transitionStateSelect,
  writeTransition,
  type DetailChanges,
  type TransitionStateRow,
} from "./transition-writes";

export interface OrderTransitionRequest {
  orderId: string;
  /** Target order status. Omit, or pass the current one, to leave it. */
  status?: OrderStatus;
  /** Target parcel status. Omit, or pass the current one, to leave it. */
  fulfillmentStatus?: FulfillmentStatus;
  /** With `status: "CANCELLED"`: the payment attempt failed, so the payment is recorded as FAILED. */
  hasPaymentFailed?: boolean;
  /** Carrier and tracking number shown to the customer. Omitted or null keeps the current value. */
  carrier?: string | null;
  trackingNumber?: string | null;
  /** Internal note for staff. Customers never see it. */
  note?: string | null;
  /** Id of the administrator who made the change; omit for the customer and for the system. */
  actorId?: string | null;
  /** What the payment provider reported, stored on the order's latest payment. */
  payment?: { method?: string; failureReason?: string };
  /**
   * The money already moved outside this call (a webhook reported it, or staff refunded in the
   * provider's dashboard): record the change without asking the provider to refund or void.
   */
  isPaymentSettledExternally?: boolean;
}

export interface OrderTransitionResult {
  /** The order after the change, with the full timeline (staff view). */
  order: OrderDetailDTO;
  /** Products whose units went back on the shelf: expire `productTags(slug)` for each. */
  restockedProductSlugs: string[];
  /** False when the request changed nothing (a repeated webhook, the status it already had). */
  changed: boolean;
}

const ORDER_MISSING_MESSAGE = "This order no longer exists.";
const STALE_ORDER_MESSAGE = "This order changed at the same moment. Reload it and try again.";
const PROVIDER_MISSING_REASON =
  "The payment provider of this order is not configured on this server, so the payment cannot be refunded " +
  "or stopped from here. Do it in the provider's dashboard, then record the change.";
/** One re-read and re-plan after a concurrent change; a second collision is reported. */
const MAX_ATTEMPTS = 2;
/** Writers queue for SQLite's single write lock; give them time instead of failing. */
const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

function describeTracking(carrier: string | null, trackingNumber: string | null): string {
  if (!trackingNumber) return carrier ? `Carrier: ${carrier}` : "Tracking details removed";
  return carrier ? `Tracking number ${trackingNumber} (${carrier})` : `Tracking number ${trackingNumber}`;
}

function detailChanges(current: TransitionStateRow, request: OrderTransitionRequest): DetailChanges {
  const carrier = request.carrier ?? current.carrier;
  const trackingNumber = request.trackingNumber ?? current.trackingNumber;
  const events: DetailChanges["events"] = [];
  if (carrier !== current.carrier || trackingNumber !== current.trackingNumber) {
    events.push({ type: "fulfillment", message: describeTracking(carrier, trackingNumber) });
  }
  if (request.note) events.push({ type: NOTE_EVENT_TYPE, message: request.note });
  return { carrier, trackingNumber, events };
}

/** Refund or void through the provider that took the payment. Capturing needs no call: it is recorded. */
async function moveMoney(effect: PaymentEffect, current: TransitionStateRow): Promise<PaymentOperationResult> {
  const payment = current.payments[0];
  if ((effect !== "refund" && effect !== "void") || !payment?.providerRef) return { ok: true };
  const provider = getPaymentProviderFor(payment.provider);
  if (!provider) return { ok: false, reason: PROVIDER_MISSING_REASON };
  return effect === "refund" ? provider.refundPayment(payment.providerRef) : provider.voidPayment(payment.providerRef);
}

type Attempt = ActionResult<OrderTransitionResult> | "stale";

async function finish(
  orderId: string,
  { plan, current, changed }: { plan: TransitionPlan; current: TransitionStateRow; changed: boolean },
): Promise<ActionResult<OrderTransitionResult>> {
  const order = await loadOrderDetail(orderId, "staff");
  if (!order) return fail("NOT_FOUND", ORDER_MISSING_MESSAGE);
  const slugs = changed && plan.shouldRestoreStock ? current.items.map((item) => item.productSlug) : [];
  return ok({ order, restockedProductSlugs: [...new Set(slugs)], changed });
}

async function attemptTransition(request: OrderTransitionRequest): Promise<Attempt> {
  const current = await db.order.findUnique({ where: { id: request.orderId }, select: transitionStateSelect });
  if (!current) return fail("NOT_FOUND", ORDER_MISSING_MESSAGE);
  const now = new Date();
  const plan = planOrderTransition(current, request, now);
  if (!plan.ok) return fail("CONFLICT", plan.message);
  const details = detailChanges(current, request);
  if (plan.events.length === 0 && details.events.length === 0) {
    return finish(request.orderId, { plan, current, changed: false });
  }

  if (!request.isPaymentSettledExternally) {
    const moved = await moveMoney(plan.paymentEffect, current);
    if (!moved.ok) return fail("PAYMENT_FAILED", moved.reason);
  }
  try {
    const write = { current, plan, details, actorId: request.actorId ?? null, payment: request.payment };
    await db.$transaction((tx) => writeTransition(tx, write), TRANSACTION_OPTIONS);
  } catch (error) {
    if (error instanceof StaleOrderError) return "stale";
    throw error;
  }
  return finish(request.orderId, { plan, current, changed: true });
}

/**
 * Move an order through its state machine and record everything that follows from it.
 *
 * Contract (admin dashboard, customer cancellation, payment webhooks):
 * - The change is planned by `planOrderTransition` (src/domain/orders): a change the graphs do not allow
 *   returns `CONFLICT` with a message for the person who asked. Changing the parcel status moves the
 *   order status along with it (shipping the parcel ships the order), and the reverse.
 * - Money moves first, through the provider that took it: cancelling an unpaid order voids the attempt,
 *   cancelling a paid order or refunding gives the money back. When the provider refuses, nothing is
 *   changed and `PAYMENT_FAILED` carries its reason. Pass `isPaymentSettledExternally` when the money
 *   already moved (webhooks, a refund made in the provider's dashboard).
 * - In one transaction: the status columns (compare-and-swap, so concurrent changes cannot both apply;
 *   a collision is retried once, then reported as `CONFLICT`), the timeline events (with `actorId`),
 *   the latest payment's status, stock put back and sales uncounted when the order ends before
 *   shipping, and the coupon redemption given back when it is cancelled.
 * - Carrier, tracking number and note can be sent alone or with a status change; a note is internal.
 * - A request that changes nothing succeeds with `changed: false`, so repeated webhooks are harmless.
 * - It does not expire caches: the caller does (`CacheTags.orders`, and `productTags(slug)` for every
 *   slug in `restockedProductSlugs`), with `updateTag` in an action or `revalidateTag(tag, "max")` in a
 *   Route Handler. It does not check who is asking: the caller must (requireAdmin, order ownership).
 */
export async function applyOrderTransition(
  request: OrderTransitionRequest,
): Promise<ActionResult<OrderTransitionResult>> {
  await io();
  for (let attempt = 1; ; attempt += 1) {
    const outcome = await attemptTransition(request);
    if (outcome !== "stale") return outcome;
    if (attempt >= MAX_ATTEMPTS) return fail("CONFLICT", STALE_ORDER_MESSAGE);
  }
}
