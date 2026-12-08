/**
 * Wording for order and parcel states: short labels for badges and the sentences written to the
 * order timeline. One state is worded one way everywhere.
 */
import type { FulfillmentStatus, OrderStatus } from "@/generated/prisma/enums";

export const ORDER_STATUS_LABELS: Readonly<Record<OrderStatus, string>> = {
  PENDING: "Awaiting payment",
  PAID: "Paid",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
};

export const FULFILLMENT_STATUS_LABELS: Readonly<Record<FulfillmentStatus, string>> = {
  UNFULFILLED: "Not packed yet",
  PACKED: "Packed",
  SHIPPED: "Shipped",
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  RETURNED: "Returned",
};

/** Timeline sentence written when an order reaches a status. */
export const STATUS_EVENT_MESSAGES: Readonly<Record<OrderStatus, string>> = {
  PENDING: "Order placed",
  PAID: "Payment confirmed",
  PROCESSING: "Order is being packed",
  SHIPPED: "Order shipped",
  DELIVERED: "Order delivered",
  CANCELLED: "Order cancelled",
  REFUNDED: "Order refunded",
};

/** Timeline sentence written when a parcel reaches a state. */
export const FULFILLMENT_EVENT_MESSAGES: Readonly<Record<FulfillmentStatus, string>> = {
  UNFULFILLED: "Waiting to be packed",
  PACKED: "Parcel packed",
  SHIPPED: "Parcel handed to the carrier",
  IN_TRANSIT: "Parcel in transit",
  OUT_FOR_DELIVERY: "Parcel out for delivery",
  DELIVERED: "Parcel delivered",
  RETURNED: "Parcel returned to the store",
};
