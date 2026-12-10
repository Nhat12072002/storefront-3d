import { StatusBadge, type StatusTone } from "@/components/admin/kit";
import { FULFILLMENT_STATUS_LABELS } from "@/domain/orders";
import type { FulfillmentStatus, OrderStatus, PaymentStatus } from "@/generated/prisma/enums";

import { PAYMENT_STATUS_LABELS } from "./order-format";

/**
 * The payment and the parcel in the legend of the order badge (OrderStatusBadge): amber waits on
 * someone, blueprint is under way, green is done, the error tone is a problem, muted ink has stopped.
 */
const PAYMENT_TONES: Readonly<Record<PaymentStatus, StatusTone>> = {
  PENDING: "warning",
  AUTHORIZED: "accent",
  SUCCEEDED: "positive",
  FAILED: "error",
  REFUNDED: "neutral",
  CANCELLED: "neutral",
};

/** Orders whose parcel waits on the studio: paid for and not yet with the carrier. */
const WAITING_ON_STUDIO: ReadonlySet<OrderStatus> = new Set(["PAID", "PROCESSING"]);

function fulfilmentTone(fulfillmentStatus: FulfillmentStatus, status: OrderStatus): StatusTone {
  if (fulfillmentStatus === "DELIVERED") return "positive";
  if (fulfillmentStatus === "RETURNED") return "neutral";
  if (fulfillmentStatus === "UNFULFILLED") return WAITING_ON_STUDIO.has(status) ? "warning" : "neutral";
  return "accent";
}

export function PaymentStatusBadge({ status, className }: { status: PaymentStatus; className?: string }) {
  return (
    <StatusBadge tone={PAYMENT_TONES[status]} className={className}>
      {PAYMENT_STATUS_LABELS[status]}
    </StatusBadge>
  );
}

export interface FulfilmentStatusBadgeProps {
  fulfillmentStatus: FulfillmentStatus;
  /** The order's status: an unpacked parcel is work waiting only on a paid order. */
  status: OrderStatus;
  className?: string;
}

export function FulfilmentStatusBadge({ fulfillmentStatus, status, className }: FulfilmentStatusBadgeProps) {
  return (
    <StatusBadge tone={fulfilmentTone(fulfillmentStatus, status)} className={className}>
      {FULFILLMENT_STATUS_LABELS[fulfillmentStatus]}
    </StatusBadge>
  );
}
