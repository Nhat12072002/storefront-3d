import type { ReactNode } from "react";

import { formatOrderDate, OrderStatusBadge } from "@/components/orders";
import type { PaymentProvider } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import type { OrderDetailDTO } from "@/types/order";

import { FulfilmentStatusBadge, PaymentStatusBadge } from "./order-badges";
import { formatOrderTime, PAYMENT_PROVIDER_LABELS } from "./order-format";

function dated(label: string, iso: string | null): string | null {
  return iso ? `${label} ${formatOrderDate(iso)}` : null;
}

/** When the order reached the status it has, where the order keeps that moment. */
function statusMoment(order: OrderDetailDTO): string | null {
  switch (order.status) {
    case "PAID":
    case "PROCESSING":
      return dated("Paid", order.paidAt);
    case "SHIPPED":
      return dated("Shipped", order.shippedAt);
    case "DELIVERED":
      return dated("Delivered", order.deliveredAt);
    case "CANCELLED":
      return dated("Cancelled", order.cancelledAt);
    default:
      return null;
  }
}

/** The carrier and tracking number once the parcel has them, else how it is to travel. */
function parcelNote(order: OrderDetailDTO): string {
  const tracking = [order.carrier, order.trackingNumber].filter(Boolean).join(" · ");
  return tracking || `${order.shippingMethodName} shipping`;
}

interface StripCell {
  term: string;
  value: ReactNode;
  note: string | null;
}

export interface OrderStatusStripProps {
  order: OrderDetailDTO;
  /** Provider of the payment that counts (the newest), or null before any payment. */
  provider: PaymentProvider | null;
  className?: string;
}

/**
 * The title block of an order sheet: when it was placed, then the order, the payment and the parcel,
 * each with its badge and the fact under it. Two by two on phones, one row from md.
 */
export function OrderStatusStrip({ order, provider, className }: OrderStatusStripProps) {
  const cells: StripCell[] = [
    {
      term: "Placed",
      value: (
        <time dateTime={order.placedAt} className="type-figure text-small text-fg">
          {formatOrderDate(order.placedAt)}
        </time>
      ),
      note: formatOrderTime(order.placedAt),
    },
    { term: "Order", value: <OrderStatusBadge status={order.status} />, note: statusMoment(order) },
    {
      term: "Payment",
      value: <PaymentStatusBadge status={order.paymentStatus} />,
      note: provider ? PAYMENT_PROVIDER_LABELS[provider] : "No payment yet",
    },
    {
      term: "Fulfilment",
      value: <FulfilmentStatusBadge fulfillmentStatus={order.fulfillmentStatus} status={order.status} />,
      note: parcelNote(order),
    },
  ];

  return (
    <dl aria-label="Order status" className={cn("grid grid-cols-2 border-y border-line md:grid-cols-4", className)}>
      {cells.map((cell) => (
        <div
          key={cell.term}
          className="flex min-w-0 flex-col items-start gap-2 border-line py-4 odd:pr-4 even:border-l even:pl-4 nth-[n+3]:border-t md:border-t-0 md:border-l md:px-5 md:first:border-l-0 md:first:pl-0"
        >
          <dt className="type-label text-fg-muted">{cell.term}</dt>
          <dd className="flex min-h-6 items-center">{cell.value}</dd>
          {cell.note ? <dd className="text-caption text-fg-muted wrap-anywhere">{cell.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
