import "server-only";

import { io } from "next/cache";

import { planOrderTransition, type OrderState, type PaymentEffect, type TransitionPlan } from "@/domain/orders";
import { PaymentProvider, PaymentStatus, type FulfillmentStatus, type OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { getPaymentProviderFor } from "@/lib/payments";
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
  /**
   * The statuses the caller saw when it offered the change. When the order is in others by the time
   * it is written (someone changed it meanwhile), nothing is written and `CONFLICT` is returned, so a
   * step sent twice, or from an old page, never lands on a state it was not meant for.
   */
  expectedState?: Pick<OrderState, "status" | "paymentStatus" | "fulfillmentStatus">;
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

/** Effects that ask the provider to move money back or stop it. */
type ProviderEffect = Extract<PaymentEffect, "refund" | "void">;

/** A refund or a void the provider made in this request. From then on it is recorded, whatever else happens. */
interface MovedMoney {
  effect: ProviderEffect;
  paymentId: string;
}

/** One request across its attempts: money it moved is never moved again, and never left unrecorded. */
interface TransitionRun {
  request: OrderTransitionRequest;
  moved: MovedMoney | null;
}

/** The status a payment takes once its money went back or its attempt was stopped. */
const MOVED_PAYMENT_STATUS: Readonly<Record<ProviderEffect, PaymentStatus>> = {
  refund: PaymentStatus.REFUNDED,
  void: PaymentStatus.CANCELLED,
};
const PAYMENT_EVENT_TYPE = "payment";
/** The timeline line, which the customer sees too, for money that moved without its order change. */
const MOVED_MONEY_EVENTS: Readonly<Record<ProviderEffect, string>> = {
  refund: "Payment refunded. The order itself was not changed.",
  void: "Payment stopped. The order itself was not changed.",
};
/** The timeline line for a full refund the provider reported by webhook (from this store or its dashboard). */
const PROVIDER_REFUND_EVENT = "Payment refunded in full.";
const MOVED_MONEY_OPENINGS: Readonly<Record<ProviderEffect, string>> = {
  refund: "The payment was refunded",
  void: "The payment was stopped",
};

function isProviderEffect(effect: PaymentEffect): effect is ProviderEffect {
  return effect === "refund" || effect === "void";
}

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

function isInExpectedState(current: TransitionStateRow, request: OrderTransitionRequest): boolean {
  const expected = request.expectedState;
  if (!expected) return true;
  return (
    current.status === expected.status &&
    current.paymentStatus === expected.paymentStatus &&
    current.fulfillmentStatus === expected.fulfillmentStatus
  );
}

type MoneyOutcome = { ok: true; moved: MovedMoney | null } | { ok: false; reason: string };

/** Refund or void through the provider that took the payment. Capturing needs no call: it is recorded. */
async function moveMoney(effect: PaymentEffect, current: TransitionStateRow): Promise<MoneyOutcome> {
  const payment = current.payments[0];
  if (!isProviderEffect(effect) || !payment?.providerRef) return { ok: true, moved: null };
  // An earlier request moved this money and its change was then refused: the payment says so already.
  if (payment.status === MOVED_PAYMENT_STATUS[effect]) return { ok: true, moved: null };
  const provider = getPaymentProviderFor(payment.provider);
  if (!provider) return { ok: false, reason: PROVIDER_MISSING_REASON };
  const result =
    effect === "refund" ? await provider.refundPayment(payment.providerRef) : await provider.voidPayment(payment.providerRef);
  if (!result.ok) return result;
  // The demo provider moves no money, so there is nothing to keep a record of.
  return { ok: true, moved: provider.kind === PaymentProvider.DEMO ? null : { effect, paymentId: payment.id } };
}

interface PaymentMove {
  effect: ProviderEffect;
  orderId: string;
  paymentId: string;
  actorId: string | null;
  /** The timeline line, which the customer sees too. */
  message: string;
}

/**
 * Give the payment its new status and the timeline its line, once: false when the payment already
 * shows that status. The order's own statuses stay as they are.
 */
function recordPaymentMove(move: PaymentMove): Promise<boolean> {
  const status = MOVED_PAYMENT_STATUS[move.effect];
  return db.$transaction(async (tx) => {
    const updated = await tx.payment.updateMany({ where: { id: move.paymentId, status: { not: status } }, data: { status } });
    if (updated.count === 0) return false;
    await tx.orderEvent.create({
      data: { orderId: move.orderId, actorId: move.actorId, type: PAYMENT_EVENT_TYPE, message: move.message },
    });
    return true;
  }, TRANSACTION_OPTIONS);
}

/**
 * Record money the provider moved for a change that was then not made: the payment's new status and
 * a line on the timeline. False when the payment already shows it, because the request that won
 * moved the same money (providers take each refund or void once) and recorded it.
 */
async function recordMovedMoney(run: TransitionRun, moved: MovedMoney): Promise<boolean> {
  const { orderId, actorId = null } = run.request;
  const message = MOVED_MONEY_EVENTS[moved.effect];
  try {
    return await recordPaymentMove({ effect: moved.effect, orderId, paymentId: moved.paymentId, actorId, message });
  } catch (error) {
    // Not lost: Stripe keeps delivering charge.refunded (and checkout.session.expired for a void) until
    // the webhook has recorded it (see recordProviderRefund).
    console.error("[orders] Money moved through the provider but could not be recorded yet.", { orderId, moved, error });
    throw error;
  }
}

/**
 * Record a full refund the payment provider reported by webhook: made by this store (normally already
 * recorded by the change that asked for it) or by staff in the provider's dashboard. The payment
 * becomes REFUNDED and the timeline says so; the order's statuses stay for staff to decide, and a later
 * refund or cancellation records the money without asking the provider again. False when the payment
 * already shows it, so repeated deliveries change nothing. Throws when the database refuses the write:
 * the webhook then answers 500 and the provider delivers the event again later.
 */
export function recordProviderRefund(payment: { orderId: string; paymentId: string }): Promise<boolean> {
  return recordPaymentMove({ effect: "refund", ...payment, actorId: null, message: PROVIDER_REFUND_EVENT });
}

/**
 * Refuse the change. Money the provider already moved in this request is recorded first, and the
 * refusal says so; when the request that won had recorded it, its own refusal stands.
 */
async function refuse(run: TransitionRun, message: string): Promise<ActionResult<never>> {
  const { moved } = run;
  if (!moved || !(await recordMovedMoney(run, moved))) return fail("CONFLICT", message);
  return fail(
    "CONFLICT",
    `${MOVED_MONEY_OPENINGS[moved.effect]}, but the order changed at the same moment, so its status stayed ` +
      "as it was. Reload it to see where it stands.",
  );
}

/** The change could not be written after the provider moved the money: record the money, then say so. */
async function failAfterMovedMoney(run: TransitionRun, moved: MovedMoney): Promise<ActionResult<never>> {
  await recordMovedMoney(run, moved);
  return fail(
    "INTERNAL",
    `${MOVED_MONEY_OPENINGS[moved.effect]}, but the order could not be updated. Try again in a moment: ` +
      "the money does not move twice.",
  );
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

async function attemptTransition(run: TransitionRun): Promise<Attempt> {
  const { request } = run;
  const current = await db.order.findUnique({ where: { id: request.orderId }, select: transitionStateSelect });
  if (!current) return fail("NOT_FOUND", ORDER_MISSING_MESSAGE);
  if (!isInExpectedState(current, request)) return refuse(run, STALE_ORDER_MESSAGE);
  const plan = planOrderTransition(current, request, new Date());
  if (!plan.ok) return refuse(run, plan.message);
  // An earlier attempt moved the money for one effect; the order, changed meanwhile, needs another or none.
  if (run.moved && plan.paymentEffect !== run.moved.effect) return refuse(run, STALE_ORDER_MESSAGE);
  const details = detailChanges(current, request);
  if (plan.events.length === 0 && details.events.length === 0) {
    return finish(request.orderId, { plan, current, changed: false });
  }

  // After a collision, the money an earlier attempt moved is recorded as it is, never moved again.
  if (!run.moved && !request.isPaymentSettledExternally) {
    const money = await moveMoney(plan.paymentEffect, current);
    if (!money.ok) return fail("PAYMENT_FAILED", money.reason);
    run.moved = money.moved;
  }
  try {
    const write = { current, plan, details, actorId: request.actorId ?? null, payment: request.payment };
    await db.$transaction((tx) => writeTransition(tx, write), TRANSACTION_OPTIONS);
  } catch (error) {
    if (error instanceof StaleOrderError) return "stale";
    if (!run.moved) throw error;
    console.error("[orders] The order could not be updated after its payment moved.", { orderId: request.orderId, error });
    return failAfterMovedMoney(run, run.moved);
  }
  return finish(request.orderId, { plan, current, changed: true });
}

/**
 * Move an order through its state machine and record everything that follows from it.
 *
 * Contract (admin dashboard, customer cancellation, payment webhooks):
 * - The change is planned by `planOrderTransition` (src/domain/orders): a change the graphs do not allow
 *   returns `CONFLICT` with a message for the person who asked. Changing the parcel status moves the
 *   order status along with it (shipping the parcel ships the order), and the reverse. With
 *   `expectedState`, an order no longer in those statuses is refused the same way.
 * - Money moves first, through the provider that took it: cancelling an unpaid order voids the attempt,
 *   cancelling a paid order or refunding gives the money back. When the provider refuses, nothing is
 *   changed and `PAYMENT_FAILED` carries its reason. Pass `isPaymentSettledExternally` when the money
 *   already moved (webhooks, a refund made in the provider's dashboard).
 * - Money the provider moved is never left unrecorded. After a collision the change is planned again
 *   and, if it still needs the same refund or void, recorded without asking the provider twice. If it
 *   is refused instead (or cannot be written: `INTERNAL`), the payment's new status and a "payment"
 *   line on the timeline are recorded, the order's statuses stay as they are, and the message says
 *   the money moved. A later refund or cancellation of that order then records it without a call.
 * - In one transaction: the status columns (compare-and-swap, so concurrent changes cannot both apply;
 *   a collision is retried once, then reported as `CONFLICT`), the timeline events (with `actorId`),
 *   the latest payment's status, stock put back and sales uncounted when the order ends before
 *   shipping, and the coupon redemption given back when it is cancelled.
 * - Carrier, tracking number and note can be sent alone or with a status change; a note is internal.
 * - A request that changes nothing succeeds with `changed: false`, so repeated webhooks are harmless.
 * - It does not expire caches: the caller does (`CacheTags.orders`, and `productTags(slug)` for every
 *   slug in `restockedProductSlugs`), with `updateTag` in an action or `revalidateTag(tag, "max")` in a
 *   Route Handler. It does not check who is asking: the caller must (the step's permission, order ownership).
 */
export async function applyOrderTransition(
  request: OrderTransitionRequest,
): Promise<ActionResult<OrderTransitionResult>> {
  await io();
  const run: TransitionRun = { request, moved: null };
  for (let attempt = 1; ; attempt += 1) {
    const outcome = await attemptTransition(run);
    if (outcome !== "stale") return outcome;
    if (attempt >= MAX_ATTEMPTS) return refuse(run, STALE_ORDER_MESSAGE);
  }
}
