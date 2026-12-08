import { randomInt } from "node:crypto";

import { describe, expect, it } from "vitest";

import { STORE } from "@/config/store";
import {
  ORDER_NUMBER_ALPHABET,
  canCustomerCancel,
  canTransitionFulfillment,
  canTransitionOrderStatus,
  deriveTrackingSteps,
  generateOrderNumber,
  hasShipped,
  isOrderNumber,
  isTerminalFulfillmentStatus,
  isTerminalOrderStatus,
  normalizeOrderNumber,
  planOrderTransition,
  type OrderState,
  type TrackingSource,
  type TransitionPlan,
} from "@/domain/orders";
import type { FulfillmentStatus, OrderStatus } from "@/generated/prisma/enums";

const ORDER_STATUSES: OrderStatus[] = ["PENDING", "PAID", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"];
const FULFILLMENT_STATUSES: FulfillmentStatus[] = [
  "UNFULFILLED",
  "PACKED",
  "SHIPPED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "RETURNED",
];

// Written out by hand (not imported) so the tests check the graph instead of repeating it.
const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["PAID", "CANCELLED"],
  PAID: ["PROCESSING", "SHIPPED", "CANCELLED", "REFUNDED"],
  PROCESSING: ["SHIPPED", "CANCELLED", "REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED"],
  DELIVERED: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

const ALLOWED_FULFILLMENT_TRANSITIONS: Record<FulfillmentStatus, FulfillmentStatus[]> = {
  UNFULFILLED: ["PACKED", "SHIPPED"],
  PACKED: ["SHIPPED"],
  SHIPPED: ["IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "DELIVERED", "RETURNED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  RETURNED: [],
};

/** The parcel state an order in each status normally has. */
const TYPICAL_FULFILLMENT: Record<OrderStatus, FulfillmentStatus> = {
  PENDING: "UNFULFILLED",
  PAID: "UNFULFILLED",
  PROCESSING: "PACKED",
  SHIPPED: "IN_TRANSIT",
  DELIVERED: "DELIVERED",
  CANCELLED: "UNFULFILLED",
  REFUNDED: "UNFULFILLED",
};

const PLACED_AT = new Date("2026-12-01T09:00:00Z");
const PAID_AT = new Date("2026-12-01T09:01:00Z");
const NOW = new Date("2026-12-08T12:00:00Z");

function orderState(status: OrderStatus, overrides: Partial<OrderState> = {}): OrderState {
  const isPaid = status !== "PENDING" && status !== "CANCELLED";
  return {
    status,
    paymentStatus: isPaid ? "SUCCEEDED" : "PENDING",
    fulfillmentStatus: TYPICAL_FULFILLMENT[status],
    paidAt: isPaid ? PAID_AT : null,
    shippedAt: status === "SHIPPED" || status === "DELIVERED" ? PAID_AT : null,
    deliveredAt: status === "DELIVERED" ? PAID_AT : null,
    cancelledAt: status === "CANCELLED" ? PAID_AT : null,
    ...overrides,
  };
}

function expectPlan(outcome: ReturnType<typeof planOrderTransition>): TransitionPlan {
  if (!outcome.ok) throw new Error(`Expected a plan, got "${outcome.reason}": ${outcome.message}`);
  return outcome;
}

describe("order status graph", () => {
  const pairs = ORDER_STATUSES.flatMap((from) => ORDER_STATUSES.map((to) => ({ from, to })));

  it.each(pairs)("$from → $to", ({ from, to }) => {
    expect(canTransitionOrderStatus(from, to)).toBe(ALLOWED_STATUS_TRANSITIONS[from].includes(to));
  });

  it.each(pairs.filter(({ from, to }) => from !== to))("plans $from → $to only when the graph allows it", ({ from, to }) => {
    const outcome = planOrderTransition(orderState(from), { status: to }, NOW);
    expect(outcome.ok).toBe(ALLOWED_STATUS_TRANSITIONS[from].includes(to));
    if (!outcome.ok) expect(outcome.reason).toBe("invalid_status_transition");
  });

  it("knows which statuses are terminal", () => {
    const terminal = ORDER_STATUSES.filter(isTerminalOrderStatus);
    expect(terminal).toEqual(["CANCELLED", "REFUNDED"]);
  });
});

describe("fulfillment graph", () => {
  const pairs = FULFILLMENT_STATUSES.flatMap((from) => FULFILLMENT_STATUSES.map((to) => ({ from, to })));

  it.each(pairs)("$from → $to", ({ from, to }) => {
    expect(canTransitionFulfillment(from, to)).toBe(ALLOWED_FULFILLMENT_TRANSITIONS[from].includes(to));
  });

  it.each(pairs.filter(({ from, to }) => from !== to))("plans parcel $from → $to only when allowed", ({ from, to }) => {
    const order = orderState("PAID", { fulfillmentStatus: from });
    const outcome = planOrderTransition(order, { fulfillmentStatus: to }, NOW);
    const isAllowed = ALLOWED_FULFILLMENT_TRANSITIONS[from].includes(to);
    if (isAllowed) {
      expect(expectPlan(outcome).next.fulfillmentStatus).toBe(to);
    } else {
      expect(outcome.ok).toBe(false);
    }
  });

  it("knows which parcel states are terminal and which mean the parcel left", () => {
    expect(FULFILLMENT_STATUSES.filter(isTerminalFulfillmentStatus)).toEqual(["RETURNED"]);
    expect(FULFILLMENT_STATUSES.filter(hasShipped)).toEqual([
      "SHIPPED",
      "IN_TRANSIT",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "RETURNED",
    ]);
  });
});

describe("planOrderTransition: payment", () => {
  it("captures the payment and stamps paidAt", () => {
    const plan = expectPlan(planOrderTransition(orderState("PENDING"), { status: "PAID" }, NOW));
    expect(plan.next).toMatchObject({ status: "PAID", paymentStatus: "SUCCEEDED", paidAt: NOW });
    expect(plan.paymentEffect).toBe("capture");
    expect(plan.events).toEqual([
      { type: "status_changed", message: "Payment confirmed", fromStatus: "PENDING", toStatus: "PAID" },
    ]);
    expect(plan.shouldRestoreStock).toBe(false);
    expect(plan.shouldReleaseCoupon).toBe(false);
  });

  it("changes nothing for a request that repeats the current state", () => {
    const plan = expectPlan(planOrderTransition(orderState("PAID"), { status: "PAID" }, NOW));
    expect(plan.events).toEqual([]);
    expect(plan.paymentEffect).toBe("none");
    expect(plan.next).toEqual(orderState("PAID"));
  });
});

describe("planOrderTransition: cancellation and refunds", () => {
  it("voids an unpaid order, restores its stock and gives the coupon back", () => {
    const plan = expectPlan(planOrderTransition(orderState("PENDING"), { status: "CANCELLED" }, NOW));
    expect(plan.next).toMatchObject({ status: "CANCELLED", paymentStatus: "CANCELLED", cancelledAt: NOW });
    expect(plan).toMatchObject({ paymentEffect: "void", shouldRestoreStock: true, shouldReleaseCoupon: true });
  });

  it("records a failed payment attempt as FAILED", () => {
    const plan = expectPlan(
      planOrderTransition(orderState("PENDING"), { status: "CANCELLED", hasPaymentFailed: true }, NOW),
    );
    expect(plan.next.paymentStatus).toBe("FAILED");
  });

  it("refunds a paid order that is cancelled before it ships", () => {
    const plan = expectPlan(planOrderTransition(orderState("PAID"), { status: "CANCELLED" }, NOW));
    expect(plan.next).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUNDED", cancelledAt: NOW });
    expect(plan).toMatchObject({ paymentEffect: "refund", shouldRestoreStock: true, shouldReleaseCoupon: true });
  });

  it("can still cancel a packed order", () => {
    const plan = expectPlan(planOrderTransition(orderState("PROCESSING"), { status: "CANCELLED" }, NOW));
    expect(plan.shouldRestoreStock).toBe(true);
  });

  it("refuses to cancel once the parcel has left, and says to refund instead", () => {
    const shippedButStillPaid = orderState("PAID", { fulfillmentStatus: "SHIPPED" });
    const outcome = planOrderTransition(shippedButStillPaid, { status: "CANCELLED" }, NOW);
    expect(outcome).toMatchObject({ ok: false, reason: "invalid_status_transition" });
    if (!outcome.ok) expect(outcome.message).toContain("Refund it instead");
  });

  it("restores stock for a refund before shipping but not after", () => {
    const beforeShipping = expectPlan(planOrderTransition(orderState("PAID"), { status: "REFUNDED" }, NOW));
    expect(beforeShipping).toMatchObject({ paymentEffect: "refund", shouldRestoreStock: true, shouldReleaseCoupon: false });
    expect(beforeShipping.next.paymentStatus).toBe("REFUNDED");

    const afterDelivery = expectPlan(planOrderTransition(orderState("DELIVERED"), { status: "REFUNDED" }, NOW));
    expect(afterDelivery).toMatchObject({ paymentEffect: "refund", shouldRestoreStock: false, shouldReleaseCoupon: false });
  });

  it("explains that a terminal order can no longer change", () => {
    const outcome = planOrderTransition(orderState("CANCELLED"), { status: "PAID" }, NOW);
    expect(outcome).toEqual({
      ok: false,
      reason: "invalid_status_transition",
      message: "This order is cancelled and can no longer change.",
    });
  });
});

describe("planOrderTransition: shipping and delivery", () => {
  it("ships the parcel when the order is marked as shipped", () => {
    const plan = expectPlan(planOrderTransition(orderState("PAID"), { status: "SHIPPED" }, NOW));
    expect(plan.next).toMatchObject({ status: "SHIPPED", fulfillmentStatus: "SHIPPED", shippedAt: NOW });
    expect(plan.events.map((event) => event.type)).toEqual(["status_changed", "fulfillment"]);
  });

  it("ships the order when the parcel is handed to the carrier", () => {
    const plan = expectPlan(planOrderTransition(orderState("PAID"), { fulfillmentStatus: "SHIPPED" }, NOW));
    expect(plan.next).toMatchObject({ status: "SHIPPED", fulfillmentStatus: "SHIPPED", shippedAt: NOW });
    expect(plan.events).toEqual([
      { type: "fulfillment", message: "Parcel handed to the carrier", fromStatus: "UNFULFILLED", toStatus: "SHIPPED" },
      { type: "status_changed", message: "Order shipped", fromStatus: "PAID", toStatus: "SHIPPED" },
    ]);
  });

  it("moves a paid order to processing when the parcel is packed", () => {
    const plan = expectPlan(planOrderTransition(orderState("PAID"), { fulfillmentStatus: "PACKED" }, NOW));
    expect(plan.next).toMatchObject({ status: "PROCESSING", fulfillmentStatus: "PACKED" });
  });

  it("delivers the order with the parcel and keeps the first shipping stamp", () => {
    const shipped = orderState("SHIPPED", { fulfillmentStatus: "OUT_FOR_DELIVERY" });
    const plan = expectPlan(planOrderTransition(shipped, { fulfillmentStatus: "DELIVERED" }, NOW));
    expect(plan.next).toMatchObject({ status: "DELIVERED", deliveredAt: NOW, shippedAt: PAID_AT });
  });

  it("walks a lagging order through shipped when its parcel is delivered", () => {
    const lagging = orderState("PAID", { fulfillmentStatus: "IN_TRANSIT" });
    const plan = expectPlan(planOrderTransition(lagging, { fulfillmentStatus: "DELIVERED" }, NOW));
    expect(plan.next).toMatchObject({ status: "DELIVERED", shippedAt: NOW, deliveredAt: NOW });
    expect(plan.events.map((event) => event.message)).toEqual(["Parcel delivered", "Order shipped", "Order delivered"]);
  });

  it("keeps the order status when the parcel only moves along the route", () => {
    const plan = expectPlan(planOrderTransition(orderState("SHIPPED"), { fulfillmentStatus: "OUT_FOR_DELIVERY" }, NOW));
    expect(plan.next.status).toBe("SHIPPED");
    expect(plan.events).toHaveLength(1);
  });

  it("refuses to fulfil an order that is not paid", () => {
    const outcome = planOrderTransition(orderState("PENDING"), { fulfillmentStatus: "PACKED" }, NOW);
    expect(outcome).toMatchObject({ ok: false, reason: "order_not_fulfillable" });
    const cancelled = planOrderTransition(orderState("CANCELLED"), { fulfillmentStatus: "PACKED" }, NOW);
    expect(cancelled).toMatchObject({ ok: false, reason: "order_not_fulfillable" });
  });

  it("still records the journey of a parcel refunded while on its way", () => {
    const refundedInTransit = orderState("REFUNDED", { fulfillmentStatus: "IN_TRANSIT", shippedAt: PAID_AT });
    const plan = expectPlan(planOrderTransition(refundedInTransit, { fulfillmentStatus: "RETURNED" }, NOW));
    expect(plan.next).toMatchObject({ status: "REFUNDED", fulfillmentStatus: "RETURNED" });
  });

  it("refuses to deliver a parcel that came back", () => {
    const returned = orderState("SHIPPED", { fulfillmentStatus: "RETURNED" });
    const outcome = planOrderTransition(returned, { status: "DELIVERED" }, NOW);
    expect(outcome).toMatchObject({ ok: false, reason: "invalid_status_transition" });
  });

  it("rejects a request whose two fields contradict each other", () => {
    const outcome = planOrderTransition(orderState("PENDING"), { status: "PAID", fulfillmentStatus: "SHIPPED" }, NOW);
    expect(outcome).toMatchObject({ ok: false, reason: "inconsistent_request" });
  });

  it("accepts both fields when they agree", () => {
    const plan = expectPlan(
      planOrderTransition(orderState("PAID"), { status: "SHIPPED", fulfillmentStatus: "IN_TRANSIT" }, NOW),
    );
    expect(plan.next).toMatchObject({ status: "SHIPPED", fulfillmentStatus: "IN_TRANSIT" });
  });
});

describe("canCustomerCancel", () => {
  it("allows cancelling an unpaid or paid order that is not packed", () => {
    expect(canCustomerCancel({ status: "PENDING", fulfillmentStatus: "UNFULFILLED" })).toBe(true);
    expect(canCustomerCancel({ status: "PAID", fulfillmentStatus: "UNFULFILLED" })).toBe(true);
  });

  it("refuses once the store started working on it or it ended", () => {
    expect(canCustomerCancel({ status: "PAID", fulfillmentStatus: "PACKED" })).toBe(false);
    for (const status of ["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"] as const) {
      expect(canCustomerCancel({ status, fulfillmentStatus: "UNFULFILLED" })).toBe(false);
    }
  });
});

describe("deriveTrackingSteps", () => {
  const base: TrackingSource = {
    status: "PENDING",
    fulfillmentStatus: "UNFULFILLED",
    placedAt: "2026-12-01T09:00:00.000Z",
    paidAt: null,
    shippedAt: null,
    deliveredAt: null,
  };

  function states(source: TrackingSource): string[] {
    return deriveTrackingSteps(source).map((step) => `${step.key}:${step.state}`);
  }

  it("lists the six steps in order with their labels", () => {
    expect(deriveTrackingSteps(base).map((step) => step.label)).toEqual([
      "Order placed",
      "Payment confirmed",
      "Packed",
      "Shipped",
      "Out for delivery",
      "Delivered",
    ]);
  });

  it("marks a new order as placed", () => {
    expect(states(base)).toEqual([
      "placed:current",
      "paid:upcoming",
      "packed:upcoming",
      "shipped:upcoming",
      "out_for_delivery:upcoming",
      "delivered:upcoming",
    ]);
    expect(deriveTrackingSteps(base)[0]?.at).toBe(base.placedAt);
  });

  it("moves to paid with the payment time", () => {
    const paid = { ...base, status: "PAID" as const, paidAt: "2026-12-01T09:01:00.000Z" };
    expect(states(paid).slice(0, 3)).toEqual(["placed:done", "paid:current", "packed:upcoming"]);
    expect(deriveTrackingSteps(paid)[1]?.at).toBe(paid.paidAt);
  });

  it("uses the packing time recorded on the timeline", () => {
    const packed = {
      ...base,
      status: "PROCESSING" as const,
      fulfillmentStatus: "PACKED" as const,
      paidAt: "2026-12-01T09:01:00.000Z",
      packedAt: "2026-12-02T10:00:00.000Z",
    };
    const steps = deriveTrackingSteps(packed);
    expect(steps[2]).toEqual({ key: "packed", label: "Packed", state: "current", at: "2026-12-02T10:00:00.000Z" });
  });

  it("marks skipped steps as done without a time", () => {
    const inTransit = {
      ...base,
      status: "SHIPPED" as const,
      fulfillmentStatus: "IN_TRANSIT" as const,
      paidAt: "2026-12-01T09:01:00.000Z",
      shippedAt: "2026-12-03T08:00:00.000Z",
    };
    expect(states(inTransit)).toEqual([
      "placed:done",
      "paid:done",
      "packed:done",
      "shipped:current",
      "out_for_delivery:upcoming",
      "delivered:upcoming",
    ]);
    expect(deriveTrackingSteps(inTransit)[2]?.at).toBeNull();
  });

  it("shows the parcel out for delivery", () => {
    const outForDelivery = {
      ...base,
      status: "SHIPPED" as const,
      fulfillmentStatus: "OUT_FOR_DELIVERY" as const,
      paidAt: "2026-12-01T09:01:00.000Z",
      shippedAt: "2026-12-03T08:00:00.000Z",
    };
    expect(states(outForDelivery)[4]).toBe("out_for_delivery:current");
  });

  it("has no current step once delivered", () => {
    const delivered = {
      ...base,
      status: "DELIVERED" as const,
      fulfillmentStatus: "DELIVERED" as const,
      paidAt: "2026-12-01T09:01:00.000Z",
      shippedAt: "2026-12-03T08:00:00.000Z",
      deliveredAt: "2026-12-05T14:00:00.000Z",
    };
    expect(deriveTrackingSteps(delivered).every((step) => step.state === "done")).toBe(true);
    expect(deriveTrackingSteps(delivered)[5]?.at).toBe(delivered.deliveredAt);
  });

  it("stops the timeline of a cancelled order where it was", () => {
    const cancelled = { ...base, status: "CANCELLED" as const, paidAt: "2026-12-01T09:01:00.000Z" };
    expect(states(cancelled)).toEqual([
      "placed:done",
      "paid:done",
      "packed:upcoming",
      "shipped:upcoming",
      "out_for_delivery:upcoming",
      "delivered:upcoming",
    ]);
  });
});

describe("order numbers", () => {
  it("joins the store prefix and six symbols", () => {
    expect(generateOrderNumber(() => 0)).toBe(`${STORE.orderNumberPrefix}-222222`);
    const sequence = [0, 1, 8, 9, 30, 31];
    let call = 0;
    expect(generateOrderNumber(() => sequence[call++] ?? 0)).toBe("SOT-23ABYZ");
  });

  it("asks the random source for indexes within the alphabet", () => {
    const bounds: number[] = [];
    generateOrderNumber((exclusiveMax) => {
      bounds.push(exclusiveMax);
      return 0;
    });
    expect(bounds).toEqual(Array.from({ length: 6 }, () => ORDER_NUMBER_ALPHABET.length));
  });

  it("uses only symbols that cannot be misread", () => {
    expect(ORDER_NUMBER_ALPHABET).toHaveLength(32);
    for (const ambiguous of ["0", "O", "1", "I"]) expect(ORDER_NUMBER_ALPHABET).not.toContain(ambiguous);
  });

  it("always produces a well-formed number with a real random source", () => {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      expect(isOrderNumber(generateOrderNumber(randomInt))).toBe(true);
    }
  });

  it("rejects a random source that leaves the alphabet", () => {
    expect(() => generateOrderNumber(() => 32)).toThrow(RangeError);
    expect(() => generateOrderNumber(() => -1)).toThrow(RangeError);
  });

  it("normalises typed numbers and validates their shape", () => {
    expect(normalizeOrderNumber(" sot-7k4p2q ")).toBe("SOT-7K4P2Q");
    expect(isOrderNumber("SOT-7K4P2Q")).toBe(true);
    expect(isOrderNumber("SOT-7K4P2")).toBe(false);
    expect(isOrderNumber("SOT-7K4P2O")).toBe(false);
    expect(isOrderNumber("ABC-7K4P2Q")).toBe(false);
  });
});
