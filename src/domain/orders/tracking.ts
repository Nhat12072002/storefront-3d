/**
 * Tracking timeline for an order. Pure function over an order snapshot (ISO-8601 strings, as in the DTOs).
 */
import type { FulfillmentStatus, OrderStatus } from "@/generated/prisma/enums";
import type { TrackingStepDTO } from "@/types/order";

type StepKey = TrackingStepDTO["key"];

/** The fields of an order the timeline is derived from. `OrderDetailDTO` satisfies this shape. */
export interface TrackingSource {
  status: OrderStatus;
  fulfillmentStatus: FulfillmentStatus;
  placedAt: string;
  paidAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  /** When the parcel was packed, if the order timeline recorded it. */
  packedAt?: string | null;
  /** When the parcel went out for delivery, if the order timeline recorded it. */
  outForDeliveryAt?: string | null;
}

const STEPS: ReadonlyArray<{ key: StepKey; label: string }> = [
  { key: "placed", label: "Order placed" },
  { key: "paid", label: "Payment confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for delivery" },
  { key: "delivered", label: "Delivered" },
];

const LAST_STEP_INDEX = STEPS.length - 1;

/** The furthest step each parcel state proves was reached. */
const STEP_REACHED_BY_FULFILLMENT: Readonly<Record<FulfillmentStatus, StepKey | null>> = {
  UNFULFILLED: null,
  PACKED: "packed",
  SHIPPED: "shipped",
  IN_TRANSIT: "shipped",
  OUT_FOR_DELIVERY: "out_for_delivery",
  DELIVERED: "delivered",
  // A returned parcel was shipped; whether it was delivered first is told by `deliveredAt`.
  RETURNED: "shipped",
};

const PAID_STATUSES: ReadonlySet<OrderStatus> = new Set(["PAID", "PROCESSING", "SHIPPED", "DELIVERED", "REFUNDED"]);
/** States in which the parcel's journey has stopped, so no step is "current". */
const HALTED_STATUSES: ReadonlySet<OrderStatus> = new Set(["CANCELLED", "REFUNDED"]);

function indexOfStep(key: StepKey): number {
  return STEPS.findIndex((step) => step.key === key);
}

function furthestReachedIndex(order: TrackingSource): number {
  const reached: StepKey[] = ["placed"];
  if (order.paidAt !== null || PAID_STATUSES.has(order.status)) reached.push("paid");
  if (order.shippedAt !== null) reached.push("shipped");
  if (order.deliveredAt !== null) reached.push("delivered");
  const byFulfillment = STEP_REACHED_BY_FULFILLMENT[order.fulfillmentStatus];
  if (byFulfillment) reached.push(byFulfillment);
  return Math.max(...reached.map(indexOfStep));
}

function timestampFor(key: StepKey, order: TrackingSource): string | null {
  switch (key) {
    case "placed":
      return order.placedAt;
    case "paid":
      return order.paidAt;
    case "packed":
      return order.packedAt ?? null;
    case "shipped":
      return order.shippedAt;
    case "out_for_delivery":
      return order.outForDeliveryAt ?? null;
    case "delivered":
      return order.deliveredAt;
  }
}

/**
 * Six-step timeline from "Order placed" to "Delivered".
 *
 * - Every step up to the furthest one reached is "done", even when the store skipped recording it
 *   (a parcel that is shipped was necessarily packed); such steps have `at: null`.
 * - The furthest step reached is "current": it is where the order is now. Once the parcel is
 *   delivered, or the order is cancelled, refunded or returned, nothing is in progress and no step
 *   is "current".
 * - `at` is the moment the step was reached, or null when it has not been or was not recorded.
 */
export function deriveTrackingSteps(order: TrackingSource): TrackingStepDTO[] {
  const reachedIndex = furthestReachedIndex(order);
  const isHalted = HALTED_STATUSES.has(order.status) || order.fulfillmentStatus === "RETURNED";
  const hasCurrentStep = !isHalted && reachedIndex < LAST_STEP_INDEX;

  function stateOf(index: number): TrackingStepDTO["state"] {
    if (index > reachedIndex) return "upcoming";
    return hasCurrentStep && index === reachedIndex ? "current" : "done";
  }

  return STEPS.map((step, index) => ({
    key: step.key,
    label: step.label,
    state: stateOf(index),
    at: index <= reachedIndex ? timestampFor(step.key, order) : null,
  }));
}
