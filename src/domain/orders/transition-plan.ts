/**
 * Plans a change to an order. Pure functions: the clock is passed in.
 *
 * `planOrderTransition` validates the requested change against both graphs in ./state-machine.ts,
 * derives the change the other field needs (shipping the parcel ships the order, delivering the
 * order delivers the parcel) and lists every side effect, so the service that applies the plan
 * contains no rules of its own.
 */
import type { FulfillmentStatus, OrderStatus, PaymentStatus } from "@/generated/prisma/enums";

import {
  FULFILLMENT_EVENT_MESSAGES,
  FULFILLMENT_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  STATUS_EVENT_MESSAGES,
} from "./labels";
import {
  ORDER_STATUS_TRANSITIONS,
  STATUS_TIMESTAMPS,
  canTransitionFulfillment,
  canTransitionOrderStatus,
  hasShipped,
  isTerminalOrderStatus,
  type OrderState,
  type OrderTimestamps,
} from "./state-machine";

export interface TransitionRequest {
  status?: OrderStatus;
  fulfillmentStatus?: FulfillmentStatus;
  /** With `status: "CANCELLED"`: the payment attempt failed, so the payment is recorded as FAILED. */
  hasPaymentFailed?: boolean;
}

export interface OrderTransitionEvent {
  type: "status_changed" | "fulfillment";
  message: string;
  fromStatus: string;
  toStatus: string;
}

/** What has to happen to the money: nothing, mark it captured, void an unpaid attempt, or give it back. */
export type PaymentEffect = "none" | "capture" | "void" | "refund";

export type TransitionRejectionReason =
  | "invalid_status_transition"
  | "invalid_fulfillment_transition"
  | "order_not_fulfillable"
  | "inconsistent_request";

export interface TransitionPlan {
  ok: true;
  next: OrderState;
  /** One entry per field that changed, in the order the changes apply. Empty when nothing changes. */
  events: OrderTransitionEvent[];
  /** Units go back on the shelf: the order ended before the parcel left. */
  shouldRestoreStock: boolean;
  /** The coupon redemption is given back. Only a cancellation does that. */
  shouldReleaseCoupon: boolean;
  paymentEffect: PaymentEffect;
}

export interface TransitionRejection {
  ok: false;
  reason: TransitionRejectionReason;
  message: string;
}

export type TransitionOutcome = TransitionPlan | TransitionRejection;

/** Order status the parcel's progress implies. The order never moves backwards because of it. */
const STATUS_IMPLIED_BY_FULFILLMENT: Readonly<Partial<Record<FulfillmentStatus, OrderStatus>>> = {
  PACKED: "PROCESSING",
  SHIPPED: "SHIPPED",
  IN_TRANSIT: "SHIPPED",
  OUT_FOR_DELIVERY: "SHIPPED",
  DELIVERED: "DELIVERED",
};

/** Position on the happy path, used to make sure implied changes only move forward. */
const STATUS_RANK: Readonly<Partial<Record<OrderStatus, number>>> = {
  PENDING: 0,
  PAID: 1,
  PROCESSING: 2,
  SHIPPED: 3,
  DELIVERED: 4,
};

const FULFILLABLE_STATUSES: ReadonlySet<OrderStatus> = new Set(["PAID", "PROCESSING", "SHIPPED", "DELIVERED"]);

function reject(reason: TransitionRejectionReason, message: string): TransitionRejection {
  return { ok: false, reason, message };
}

function paymentEffectFor(target: OrderStatus, state: OrderState): PaymentEffect {
  if (target === "PAID") return "capture";
  if (target === "REFUNDED") return "refund";
  if (target === "CANCELLED") return state.paymentStatus === "SUCCEEDED" ? "refund" : "void";
  return "none";
}

function paymentStatusAfter(effect: PaymentEffect, current: PaymentStatus, hasPaymentFailed: boolean): PaymentStatus {
  if (effect === "capture") return "SUCCEEDED";
  if (effect === "refund") return "REFUNDED";
  if (effect === "void") return hasPaymentFailed ? "FAILED" : "CANCELLED";
  return current;
}

function stampsFor(target: OrderStatus, state: OrderState, now: Date): Partial<OrderTimestamps> {
  const stamps: Partial<OrderTimestamps> = {};
  for (const column of STATUS_TIMESTAMPS[target] ?? []) stamps[column] = state[column] ?? now;
  return stamps;
}

function fulfillmentImpliedBy(target: OrderStatus, current: FulfillmentStatus): FulfillmentStatus {
  if (target === "SHIPPED" && !hasShipped(current)) return "SHIPPED";
  if (target === "DELIVERED") return "DELIVERED";
  return current;
}

function checkStatusChange(state: OrderState, target: OrderStatus): TransitionRejection | null {
  const from = ORDER_STATUS_LABELS[state.status].toLowerCase();
  if (!canTransitionOrderStatus(state.status, target)) {
    const message = isTerminalOrderStatus(state.status)
      ? `This order is ${from} and can no longer change.`
      : `An order that is ${from} cannot become ${ORDER_STATUS_LABELS[target].toLowerCase()}.`;
    return reject("invalid_status_transition", message);
  }
  if (target === "CANCELLED" && hasShipped(state.fulfillmentStatus)) {
    return reject("invalid_status_transition", "An order that has shipped cannot be cancelled. Refund it instead.");
  }
  if (target === "DELIVERED" && state.fulfillmentStatus === "RETURNED") {
    return reject("invalid_status_transition", "A parcel that was returned cannot be marked as delivered.");
  }
  return null;
}

function applyStatusChange(
  plan: TransitionPlan,
  target: OrderStatus,
  now: Date,
  hasPaymentFailed: boolean,
): TransitionOutcome {
  const state = plan.next;
  const rejection = checkStatusChange(state, target);
  if (rejection) return rejection;

  const paymentEffect = paymentEffectFor(target, state);
  const fulfillmentStatus = fulfillmentImpliedBy(target, state.fulfillmentStatus);
  const events: OrderTransitionEvent[] = [
    { type: "status_changed", message: STATUS_EVENT_MESSAGES[target], fromStatus: state.status, toStatus: target },
  ];
  if (fulfillmentStatus !== state.fulfillmentStatus) {
    events.push({
      type: "fulfillment",
      message: FULFILLMENT_EVENT_MESSAGES[fulfillmentStatus],
      fromStatus: state.fulfillmentStatus,
      toStatus: fulfillmentStatus,
    });
  }
  const endsBeforeShipping = !hasShipped(state.fulfillmentStatus) && (target === "CANCELLED" || target === "REFUNDED");

  return {
    ok: true,
    next: {
      ...state,
      ...stampsFor(target, state, now),
      status: target,
      fulfillmentStatus,
      paymentStatus: paymentStatusAfter(paymentEffect, state.paymentStatus, hasPaymentFailed),
    },
    events: [...plan.events, ...events],
    shouldRestoreStock: plan.shouldRestoreStock || endsBeforeShipping,
    shouldReleaseCoupon: plan.shouldReleaseCoupon || target === "CANCELLED",
    paymentEffect: paymentEffect === "none" ? plan.paymentEffect : paymentEffect,
  };
}

function checkFulfillmentChange(state: OrderState, target: FulfillmentStatus): TransitionRejection | null {
  if (!canTransitionFulfillment(state.fulfillmentStatus, target)) {
    const from = FULFILLMENT_STATUS_LABELS[state.fulfillmentStatus].toLowerCase();
    const to = FULFILLMENT_STATUS_LABELS[target].toLowerCase();
    return reject("invalid_fulfillment_transition", `A parcel that is "${from}" cannot become "${to}".`);
  }
  // A refund does not stop a parcel that is already on its way, so its journey can still be recorded.
  const isRefundedAfterShipping = state.status === "REFUNDED" && hasShipped(state.fulfillmentStatus);
  if (!FULFILLABLE_STATUSES.has(state.status) && !isRefundedAfterShipping) {
    return reject(
      "order_not_fulfillable",
      "Only a paid order that has not been cancelled or refunded can be fulfilled.",
    );
  }
  return null;
}

function applyFulfillmentChange(plan: TransitionPlan, target: FulfillmentStatus, now: Date): TransitionOutcome {
  const state = plan.next;
  const rejection = checkFulfillmentChange(state, target);
  if (rejection) return rejection;

  const moved: TransitionPlan = {
    ...plan,
    next: { ...state, fulfillmentStatus: target },
    events: [
      ...plan.events,
      {
        type: "fulfillment",
        message: FULFILLMENT_EVENT_MESSAGES[target],
        fromStatus: state.fulfillmentStatus,
        toStatus: target,
      },
    ],
  };
  const impliedStatus = STATUS_IMPLIED_BY_FULFILLMENT[target];
  return impliedStatus ? advanceOrderTo(moved, impliedStatus, now) : moved;
}

/**
 * The furthest happy-path status that `from` can move to directly without passing `target`, so a
 * jump such as "paid" to "delivered" goes through "shipped" instead of being refused.
 */
function nextStatusToward(from: OrderStatus, target: OrderStatus): OrderStatus | undefined {
  const targetRank = STATUS_RANK[target] ?? -1;
  const reachable = ORDER_STATUS_TRANSITIONS[from].filter((status) => (STATUS_RANK[status] ?? Infinity) <= targetRank);
  return reachable.sort((left, right) => (STATUS_RANK[right] ?? 0) - (STATUS_RANK[left] ?? 0))[0];
}

/** Move the order forward until it reaches the status the parcel implies. It never moves backwards. */
function advanceOrderTo(plan: TransitionPlan, impliedStatus: OrderStatus, now: Date): TransitionOutcome {
  const impliedRank = STATUS_RANK[impliedStatus] ?? -1;
  let outcome: TransitionOutcome = plan;
  while (outcome.ok && (STATUS_RANK[outcome.next.status] ?? Infinity) < impliedRank) {
    const step = nextStatusToward(outcome.next.status, impliedStatus);
    if (!step) return outcome;
    outcome = applyStatusChange(outcome, step, now, false);
  }
  return outcome;
}

/**
 * Plan a change of `status`, `fulfillmentStatus` or both. A request that changes nothing yields a
 * plan with no events. When both fields are given, the status applies first and the parcel's
 * progress must not contradict it.
 */
export function planOrderTransition(current: OrderState, request: TransitionRequest, now: Date): TransitionOutcome {
  const { status, fulfillmentStatus, hasPaymentFailed = false } = request;
  const unchanged: TransitionPlan = {
    ok: true,
    next: { ...current },
    events: [],
    shouldRestoreStock: false,
    shouldReleaseCoupon: false,
    paymentEffect: "none",
  };

  const afterStatus =
    status && status !== current.status ? applyStatusChange(unchanged, status, now, hasPaymentFailed) : unchanged;
  if (!afterStatus.ok) return afterStatus;

  const plan =
    fulfillmentStatus && fulfillmentStatus !== afterStatus.next.fulfillmentStatus
      ? applyFulfillmentChange(afterStatus, fulfillmentStatus, now)
      : afterStatus;
  if (!plan.ok) return plan;

  if (status && plan.next.status !== status) {
    const parcel = FULFILLMENT_STATUS_LABELS[plan.next.fulfillmentStatus].toLowerCase();
    const order = ORDER_STATUS_LABELS[status].toLowerCase();
    return reject("inconsistent_request", `A parcel that is "${parcel}" does not fit an order that is ${order}.`);
  }
  return plan;
}
