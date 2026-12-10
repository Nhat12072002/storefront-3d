import type { ReactNode } from "react";

import { hasRegionList } from "@/config/regions";
import { SHIPPING_COUNTRIES } from "@/config/store";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { AddressSnapshot, OrderDetailDTO, OrderTrackingDTO } from "@/types/order";

import { formatOrderDate } from "./format";
import { OrderItemsList } from "./order-items-list";
import { OrderStatusBadge } from "./order-status-badge";
import { OrderTimeline } from "./order-timeline";
import { OrderTotals } from "./order-totals";

function countryName(code: string): string {
  return SHIPPING_COUNTRIES.find((country) => country.code === code)?.name ?? code;
}

/**
 * Where the city, region and postal code go. The US, Canada and Australia write them on one line
 * ("San Francisco, CA 94105"); elsewhere the postal code leads and a free-text region follows.
 */
function localityLines(address: AddressSnapshot): Array<string | null | undefined> {
  if (hasRegionList(address.country)) {
    const cityAndRegion = [address.city, address.region].filter(Boolean).join(", ");
    return [[cityAndRegion, address.postalCode].filter(Boolean).join(" ")];
  }
  return [[address.postalCode, address.city].filter(Boolean).join(" "), address.region];
}

function AddressLines({ address }: { address: AddressSnapshot }) {
  const lines = [
    `${address.firstName} ${address.lastName}`,
    address.company,
    address.line1,
    address.line2,
    ...localityLines(address),
    countryName(address.country),
  ].filter((line): line is string => Boolean(line));
  return (
    <address className="text-small text-fg-muted not-italic">
      {lines.map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
    </address>
  );
}

/** Why the journey stopped, for orders that will not travel further. */
function haltedLabelOf(order: OrderDetailDTO): string | null {
  if (order.status === "CANCELLED") {
    return order.cancelledAt ? `Cancelled on ${formatOrderDate(order.cancelledAt)}` : "Cancelled";
  }
  if (order.status === "REFUNDED") return "Refunded";
  return null;
}

function AsideBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <h2 className="type-label text-fg-muted">{title}</h2>
      {children}
    </div>
  );
}

export interface OrderTrackingViewProps {
  tracking: OrderTrackingDTO;
  /** Lists the order's events under the steps: useful when following an order, noise right after placing it. */
  isActivityShown?: boolean;
  className?: string;
}

/**
 * An order as the shopper follows it: its number, status and date, the journey so far, then the
 * items and totals beside where it goes and how it was paid. Composes the shared order pieces, and
 * is used by the confirmation page, order tracking and the account's order detail.
 */
export function OrderTrackingView({ tracking, isActivityShown = false, className }: OrderTrackingViewProps) {
  const { order, steps, etaLabel } = tracking;

  return (
    <div className={cn("flex flex-col gap-12 md:gap-16", className)}>
      <div className="flex flex-col gap-8 border-y border-line py-8 md:py-10">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <p className="type-label text-fg-muted">
              Order <span className="type-figure text-fg">{order.number}</span>
            </p>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="type-label text-fg-muted">
            Placed <time dateTime={order.placedAt}>{formatOrderDate(order.placedAt)}</time>
          </p>
        </div>
        <OrderTimeline
          steps={steps}
          etaLabel={etaLabel}
          haltedLabel={haltedLabelOf(order)}
          events={isActivityShown ? order.events : undefined}
        />
      </div>
      <div className="grid grid-cols-4 gap-x-gutter gap-y-12 md:grid-cols-8 lg:grid-cols-12">
        <section aria-labelledby="order-items" className="col-span-4 md:col-span-8 lg:col-span-7">
          <h2 id="order-items" className="type-label text-fg-muted">
            Items
          </h2>
          <OrderItemsList items={order.items} currency={order.currency} className="mt-4" />
          <OrderTotals order={order} className="mt-6 md:ml-auto md:max-w-sm" />
        </section>
        <aside
          aria-label="Delivery and payment"
          className="col-span-4 flex flex-col gap-8 md:col-span-8 lg:col-span-4 lg:col-start-9"
        >
          <AsideBlock title="Delivering to">
            <AddressLines address={order.shippingAddress} />
          </AsideBlock>
          <AsideBlock title="Contact">
            <p className="text-small text-fg-muted">{order.email}</p>
          </AsideBlock>
          <AsideBlock title="Payment">
            <p className="text-small text-fg-muted">
              {order.isDemoPayment
                ? "Demo payment: nothing was charged."
                : `Paid ${formatMoney(order.grandTotal, { currency: order.currency })}`}
            </p>
          </AsideBlock>
          {order.trackingNumber ? (
            <AsideBlock title="Tracking">
              <p className="text-small text-fg-muted">
                {order.carrier ? `${order.carrier} ` : null}
                <span className="type-figure">{order.trackingNumber}</span>
              </p>
            </AsideBlock>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
