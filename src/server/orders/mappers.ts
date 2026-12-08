import "server-only";

import { z } from "zod";

import { deriveTrackingSteps } from "@/domain/orders";
import { formatEstimatedDeliveryLabel } from "@/domain/shipping";
import type { Prisma } from "@/generated/prisma/client";
import { FulfillmentStatus, OrderStatus, PaymentProvider } from "@/generated/prisma/enums";
import type { AddressSnapshot, OrderDetailDTO, OrderSummaryDTO, OrderTrackingDTO } from "@/types/order";

import type { OrderDetailRow, OrderSummaryRow } from "./selects";

/**
 * Who an order is shown to. Customers (account pages, tracking) do not see the staff's internal
 * notes; staff (admin) see the whole timeline.
 */
export type OrderAudience = "customer" | "staff";

/** OrderEvent.type of an internal note written by staff. */
export const NOTE_EVENT_TYPE = "note";

const addressSnapshotSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  company: z.string().nullish(),
  line1: z.string(),
  line2: z.string().nullish(),
  city: z.string(),
  region: z.string().nullish(),
  postalCode: z.string(),
  country: z.string(),
  phone: z.string().nullish(),
});

/** The stored snapshot, or an empty address (with a warning) when the JSON was damaged. */
export function parseAddressSnapshot(value: Prisma.JsonValue): AddressSnapshot {
  const parsed = addressSnapshotSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  console.warn("[orders] An order address snapshot has an unexpected shape.");
  return { firstName: "", lastName: "", line1: "", city: "", postalCode: "", country: "" };
}

function toIso(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}

export function toOrderSummaryDTO(row: OrderSummaryRow): OrderSummaryDTO {
  const address = parseAddressSnapshot(row.shippingAddress);
  return {
    id: row.id,
    number: row.number,
    email: row.email,
    customerName: `${address.firstName} ${address.lastName}`.trim(),
    status: row.status,
    paymentStatus: row.paymentStatus,
    fulfillmentStatus: row.fulfillmentStatus,
    itemCount: row.items.reduce((count, item) => count + item.quantity, 0),
    grandTotal: row.grandTotal,
    currency: row.currency,
    placedAt: row.placedAt.toISOString(),
    thumbnailUrl: row.items[0]?.imageUrl ?? null,
  };
}

export function toOrderDetailDTO(row: OrderDetailRow, audience: OrderAudience): OrderDetailDTO {
  const events = audience === "staff" ? row.events : row.events.filter((event) => event.type !== NOTE_EVENT_TYPE);
  return {
    ...toOrderSummaryDTO(row),
    userId: row.userId,
    phone: row.phone,
    subtotal: row.subtotal,
    discountTotal: row.discountTotal,
    shippingTotal: row.shippingTotal,
    taxTotal: row.taxTotal,
    couponCode: row.couponCode,
    shippingMethodName: row.shippingMethodName,
    shippingAddress: parseAddressSnapshot(row.shippingAddress),
    billingAddress: parseAddressSnapshot(row.billingAddress),
    customerNote: row.customerNote,
    carrier: row.carrier,
    trackingNumber: row.trackingNumber,
    paidAt: toIso(row.paidAt),
    shippedAt: toIso(row.shippedAt),
    deliveredAt: toIso(row.deliveredAt),
    cancelledAt: toIso(row.cancelledAt),
    items: row.items.map((item) => ({ ...item })),
    payments: row.payments.map((payment) => ({ ...payment, createdAt: payment.createdAt.toISOString() })),
    events: events.map((event) => ({
      id: event.id,
      type: event.type,
      message: event.message,
      createdAt: event.createdAt.toISOString(),
    })),
    isDemoPayment: row.payments.some((payment) => payment.provider === PaymentProvider.DEMO),
  };
}

/** When the parcel first reached `status`, as the timeline recorded it. */
function reachedAt(row: OrderDetailRow, status: FulfillmentStatus): string | null {
  const event = row.events.find((candidate) => candidate.type === "fulfillment" && candidate.toStatus === status);
  return event ? event.createdAt.toISOString() : null;
}

/** Orders that promise no delivery date: unpaid, over, or stopped. */
const NO_ESTIMATE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.PENDING,
  OrderStatus.DELIVERED,
  OrderStatus.CANCELLED,
  OrderStatus.REFUNDED,
]);
const NO_ESTIMATE_FULFILLMENT: ReadonlySet<FulfillmentStatus> = new Set([
  FulfillmentStatus.DELIVERED,
  FulfillmentStatus.RETURNED,
]);

function estimateDelivery(row: OrderDetailRow): string | null {
  if (NO_ESTIMATE_STATUSES.has(row.status) || NO_ESTIMATE_FULFILLMENT.has(row.fulfillmentStatus)) return null;
  if (!row.shippingMethod) return null;
  const from = row.shippedAt ?? row.paidAt ?? row.placedAt;
  return formatEstimatedDeliveryLabel(from, row.shippingMethod.minDays, row.shippingMethod.maxDays);
}

export function toOrderTrackingDTO(row: OrderDetailRow, audience: OrderAudience): OrderTrackingDTO {
  const order = toOrderDetailDTO(row, audience);
  const steps = deriveTrackingSteps({
    ...order,
    packedAt: reachedAt(row, FulfillmentStatus.PACKED),
    outForDeliveryAt: reachedAt(row, FulfillmentStatus.OUT_FOR_DELIVERY),
  });
  return { order, steps, etaLabel: estimateDelivery(row) };
}
