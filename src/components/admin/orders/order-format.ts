/**
 * Wording of the admin's order pages that src/domain/orders/labels.ts does not hold (it names the
 * order and parcel states): payment states and providers, timeline entries, the list's period
 * filter, the sentence that says where an order stands, and times of day. Pure, so the server and
 * the browser print the same text.
 */
import { STORE } from "@/config/store";
import type { FulfillmentStatus, OrderStatus, PaymentProvider, PaymentStatus } from "@/generated/prisma/enums";
import type { PlacedWithinDays } from "@/lib/validation/admin/orders";

export const PAYMENT_STATUS_LABELS: Readonly<Record<PaymentStatus, string>> = {
  PENDING: "Pending",
  AUTHORIZED: "Authorised",
  SUCCEEDED: "Paid",
  FAILED: "Failed",
  REFUNDED: "Refunded",
  CANCELLED: "Voided",
};

export const PAYMENT_PROVIDER_LABELS: Readonly<Record<PaymentProvider, string>> = {
  DEMO: "Demo payment",
  STRIPE: "Stripe",
};

export const PLACED_WITHIN_LABELS: Readonly<Record<PlacedWithinDays, string>> = {
  "7": "Last 7 days",
  "30": "Last 30 days",
  "90": "Last 90 days",
};

/** OrderEvent.type as the timeline names it; an unknown type prints as stored. */
const EVENT_TYPE_LABELS: Readonly<Record<string, string>> = {
  created: "Placed",
  status_changed: "Order",
  fulfillment: "Parcel",
  payment: "Payment",
};

export function eventTypeLabel(type: string): string {
  return EVENT_TYPE_LABELS[type] ?? type;
}

const TIME_FORMAT = new Intl.DateTimeFormat(STORE.locale, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

/** "18:40 UTC": the time of day beside a date from formatOrderDate, pinned to UTC like every admin date. */
export function formatOrderTime(iso: string): string {
  return `${TIME_FORMAT.format(new Date(iso))} UTC`;
}

const PARCEL_STANDING: Readonly<Partial<Record<FulfillmentStatus, string>>> = {
  SHIPPED: "With the carrier, on its way.",
  IN_TRANSIT: "In transit to the customer.",
  OUT_FOR_DELIVERY: "Out for delivery today.",
  RETURNED: "The parcel came back to the studio.",
};

const PARCEL_ON_ITS_WAY: ReadonlySet<FulfillmentStatus> = new Set(["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY"]);

/** Where an order stands, in one sentence, above the steps the sheet offers. */
export function orderStanding(status: OrderStatus, fulfillmentStatus: FulfillmentStatus): string {
  if (status === "PENDING") return "Waiting for the payment. Nothing has been charged yet.";
  if (status === "CANCELLED") return "Cancelled. The order is closed.";
  if (status === "REFUNDED") {
    return PARCEL_ON_ITS_WAY.has(fulfillmentStatus)
      ? "Refunded while the parcel is still on its way. Its journey can still be recorded."
      : "Refunded. The order is closed.";
  }
  if (fulfillmentStatus === "UNFULFILLED") {
    return status === "PROCESSING" ? "Being packed." : "Paid and waiting to be packed.";
  }
  if (fulfillmentStatus === "PACKED") return "Packed and waiting for the carrier.";
  if (fulfillmentStatus === "DELIVERED") return "Delivered. Nothing is left to do unless it comes back.";
  return PARCEL_STANDING[fulfillmentStatus] ?? "";
}
