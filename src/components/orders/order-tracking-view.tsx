import Image from "next/image";
import Link from "next/link";

import { hasRegionList } from "@/config/regions";
import { routes } from "@/config/routes";
import { SHIPPING_COUNTRIES } from "@/config/store";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { AddressSnapshot, OrderTrackingDTO } from "@/types/order";

import { TrackingSteps } from "./tracking-steps";

const PLACED_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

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

function TotalRow({ term, value, isStrong = false }: { term: string; value: string; isStrong?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4",
        isStrong ? "border-t border-line pt-4 mt-2" : "py-1.5",
      )}
    >
      <dt className={isStrong ? "text-body" : "text-small text-fg-muted"}>{term}</dt>
      <dd className={cn("type-figure", isStrong ? "text-title-sm" : "text-small")}>{value}</dd>
    </div>
  );
}

/**
 * An order as the shopper follows it: its number and date, the steps so far, then the items with
 * the totals beside where it goes and how. Shared by the confirmation page and order tracking.
 */
export function OrderTrackingView({ tracking, className }: { tracking: OrderTrackingDTO; className?: string }) {
  const { order, steps, etaLabel } = tracking;

  return (
    <div className={cn("flex flex-col gap-12 md:gap-16", className)}>
      <div className="flex flex-col gap-8 border-y border-line py-8 md:py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <p className="type-label text-fg-muted">
            Order <span className="type-figure text-fg">{order.number}</span>
          </p>
          <p className="type-label text-fg-muted">
            Placed <time dateTime={order.placedAt}>{PLACED_DATE.format(new Date(order.placedAt))}</time>
          </p>
          {etaLabel ? <p className="type-label text-accent">{etaLabel}</p> : null}
        </div>
        <TrackingSteps steps={steps} />
      </div>
      <div className="grid grid-cols-4 gap-x-gutter gap-y-12 md:grid-cols-8 lg:grid-cols-12">
        <section aria-labelledby="order-items" className="col-span-4 md:col-span-8 lg:col-span-7">
          <h2 id="order-items" className="type-label text-fg-muted">
            Items
          </h2>
          <ul className="mt-4 border-t border-line">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-5 border-b border-line py-5">
                <div className="relative size-20 shrink-0 overflow-hidden rounded-xs ground-surface md:size-24">
                  {item.imageUrl ? (
                    <Image src={item.imageUrl} alt="" fill sizes="96px" className="object-contain p-[8%]" />
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Link href={routes.product(item.productSlug)} className="text-body hover:underline">
                    {item.productName}
                  </Link>
                  <p className="text-small text-fg-muted">{item.variantName}</p>
                  <p className="type-label text-fg-muted">
                    {item.quantity} × {formatMoney(item.unitPrice)}
                  </p>
                </div>
                <p className="type-figure text-small">{formatMoney(item.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-6 flex flex-col md:ml-auto md:max-w-sm">
            <TotalRow term="Subtotal" value={formatMoney(order.subtotal)} />
            {order.discountTotal > 0 ? (
              <TotalRow
                term={order.couponCode ? `Discount (${order.couponCode})` : "Discount"}
                value={`−${formatMoney(order.discountTotal)}`}
              />
            ) : null}
            <TotalRow
              term={order.shippingMethodName}
              value={order.shippingTotal === 0 ? "Free" : formatMoney(order.shippingTotal)}
            />
            <TotalRow term="Tax" value={formatMoney(order.taxTotal)} />
            <TotalRow term="Total" value={formatMoney(order.grandTotal)} isStrong />
          </dl>
        </section>
        <aside
          aria-label="Delivery and payment"
          className="col-span-4 flex flex-col gap-8 md:col-span-8 lg:col-span-4 lg:col-start-9"
        >
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <h2 className="type-label text-fg-muted">Delivering to</h2>
            <AddressLines address={order.shippingAddress} />
          </div>
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <h2 className="type-label text-fg-muted">Contact</h2>
            <p className="text-small text-fg-muted">{order.email}</p>
          </div>
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <h2 className="type-label text-fg-muted">Payment</h2>
            <p className="text-small text-fg-muted">
              {order.isDemoPayment ? "Demo payment: nothing was charged." : `Paid ${formatMoney(order.grandTotal)}`}
            </p>
          </div>
          {order.trackingNumber ? (
            <div className="flex flex-col gap-3 border-t border-line pt-4">
              <h2 className="type-label text-fg-muted">Tracking</h2>
              <p className="text-small text-fg-muted">
                {order.carrier ? `${order.carrier} ` : null}
                <span className="type-figure">{order.trackingNumber}</span>
              </p>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
