/**
 * Order state machine: the two transition graphs and the questions asked of them. Pure data and
 * pure functions.
 *
 * Two status fields move together:
 *   - `status` is the commercial life of the order (payment, cancellation, refund);
 *   - `fulfillmentStatus` is where the parcel is.
 * `planOrderTransition` in ./transition-plan.ts combines both graphs into one validated plan.
 */
import type { FulfillmentStatus, OrderStatus, PaymentStatus } from "@/generated/prisma/enums";

export const ORDER_STATUS_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  PENDING: ["PAID", "CANCELLED"],
  PAID: ["PROCESSING", "SHIPPED", "CANCELLED", "REFUNDED"],
  PROCESSING: ["SHIPPED", "CANCELLED", "REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED"],
  DELIVERED: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

export const FULFILLMENT_STATUS_TRANSITIONS: Readonly<Record<FulfillmentStatus, readonly FulfillmentStatus[]>> = {
  UNFULFILLED: ["PACKED", "SHIPPED"],
  PACKED: ["SHIPPED"],
  SHIPPED: ["IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "DELIVERED", "RETURNED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  RETURNED: [],
};

export interface OrderTimestamps {
  paidAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
}

export interface OrderState extends OrderTimestamps {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
}

/**
 * Timestamp columns a status stamps the first time the order reaches it. Delivering an order that
 * was never marked as shipped stamps both, so the timeline has no gap.
 */
export const STATUS_TIMESTAMPS: Readonly<Partial<Record<OrderStatus, ReadonlyArray<keyof OrderTimestamps>>>> = {
  PAID: ["paidAt"],
  SHIPPED: ["shippedAt"],
  DELIVERED: ["shippedAt", "deliveredAt"],
  CANCELLED: ["cancelledAt"],
};

const NOT_SHIPPED: ReadonlySet<FulfillmentStatus> = new Set(["UNFULFILLED", "PACKED"]);

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_STATUS_TRANSITIONS[from].includes(to);
}

export function canTransitionFulfillment(from: FulfillmentStatus, to: FulfillmentStatus): boolean {
  return FULFILLMENT_STATUS_TRANSITIONS[from].includes(to);
}

/** A terminal state accepts no further change of that field. */
export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return ORDER_STATUS_TRANSITIONS[status].length === 0;
}

export function isTerminalFulfillmentStatus(status: FulfillmentStatus): boolean {
  return FULFILLMENT_STATUS_TRANSITIONS[status].length === 0;
}

/** True once the parcel has left the store (it may since have been delivered or returned). */
export function hasShipped(fulfillmentStatus: FulfillmentStatus): boolean {
  return !NOT_SHIPPED.has(fulfillmentStatus);
}

/** A customer may cancel their own order while it awaits payment or is paid, and nothing is packed. */
export function canCustomerCancel(order: Pick<OrderState, "status" | "fulfillmentStatus">): boolean {
  return (order.status === "PENDING" || order.status === "PAID") && order.fulfillmentStatus === "UNFULFILLED";
}
