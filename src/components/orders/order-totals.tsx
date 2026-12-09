import type { ReactNode } from "react";

import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { OrderDetailDTO, OrderSummaryDTO } from "@/types/order";

import { formatItemCount } from "./format";

export interface OrderTotalsProps {
  /** A detail DTO shows the whole breakdown; a summary DTO shows the item count and the total. */
  order: OrderSummaryDTO | OrderDetailDTO;
  className?: string;
}

function isDetail(order: OrderSummaryDTO | OrderDetailDTO): order is OrderDetailDTO {
  return "subtotal" in order;
}

function Row({ term, children, isAccent = false }: { term: ReactNode; children: ReactNode; isAccent?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-1.5">
      <dt className="text-small text-fg-muted">{term}</dt>
      <dd className={cn("type-figure text-small", isAccent ? "text-accent" : "text-fg")}>{children}</dd>
    </div>
  );
}

function DetailRows({ order }: { order: OrderDetailDTO }) {
  const money = (cents: number) => formatMoney(cents, { currency: order.currency });
  return (
    <>
      <Row term={`Subtotal, ${formatItemCount(order.itemCount)}`}>{money(order.subtotal)}</Row>
      {order.discountTotal > 0 ? (
        <Row term={order.couponCode ? `Discount, ${order.couponCode}` : "Discount"} isAccent>
          −{money(order.discountTotal)}
        </Row>
      ) : null}
      <Row term={`Shipping, ${order.shippingMethodName}`}>
        {order.shippingTotal === 0 ? "Free" : money(order.shippingTotal)}
      </Row>
      <Row term="Tax">{money(order.taxTotal)}</Row>
    </>
  );
}

/**
 * The money of an order as a short ledger: subtotal, discount (with its code), shipping (with the
 * method), tax, and the total under a stronger rule in larger light figures. Integer cents in, the
 * order's currency out.
 */
export function OrderTotals({ order, className }: OrderTotalsProps) {
  return (
    <dl className={cn("flex flex-col", className)}>
      {isDetail(order) ? <DetailRows order={order} /> : <Row term="Items">{formatItemCount(order.itemCount)}</Row>}
      <div className="mt-3 flex items-baseline justify-between gap-6 border-t border-line-strong pt-4">
        <dt className="text-body font-medium text-fg">Total</dt>
        <dd className="type-figure text-title-sm font-light text-fg">
          {formatMoney(order.grandTotal, { currency: order.currency })}
        </dd>
      </div>
    </dl>
  );
}
