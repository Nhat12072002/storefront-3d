import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { formatItemCount, formatOrderDate, OrderItemThumb, OrderStatusBadge } from "@/components/orders";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { routes } from "@/config/routes";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { OrderSummaryDTO } from "@/types/order";

/** Thumbnail tile widths (phones, md and up), for the `sizes` hint. */
const THUMB_SIZES = "(min-width: 768px) 72px, 64px";
const SKELETON_ROWS = 3;

/**
 * Phones: thumbnail on the left; number and total on the first line, the date and item count under
 * them, the status last. From md: one line, read across like a table (number, status, items, total).
 */
const ROW_GRID =
  "grid grid-cols-[4rem_minmax(0,1fr)_auto] gap-x-4 gap-y-1 md:grid-cols-[4.5rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.6fr)_minmax(0,0.8fr)_1.25rem] md:items-center md:gap-x-6";

function OrderRow({ order }: { order: OrderSummaryDTO }) {
  return (
    <li
      className={cn(
        ROW_GRID,
        "group/order relative border-b border-line py-4 md:py-5",
        "has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring",
      )}
    >
      <div className="relative col-start-1 row-span-3 row-start-1 aspect-square self-start overflow-hidden rounded-xs bg-surface transition-opacity duration-base group-hover/order:opacity-85 md:row-span-1">
        <OrderItemThumb src={order.thumbnailUrl} sizes={THUMB_SIZES} />
      </div>
      <div className="col-start-2 row-span-2 row-start-1 flex min-w-0 flex-col gap-1 md:row-span-1">
        {/* The number links the whole row: its ::after covers the line. */}
        <Link
          href={routes.accountOrder(order.number)}
          className="type-figure text-body text-fg underline decoration-transparent underline-offset-[0.22em] transition-[text-decoration-color] duration-base group-hover/order:decoration-current after:absolute after:inset-0 focus-visible:outline-none"
        >
          <VisuallyHidden>Order </VisuallyHidden>
          {order.number}
        </Link>
        <span className="type-label text-fg-muted">
          Placed <time dateTime={order.placedAt}>{formatOrderDate(order.placedAt)}</time>
        </span>
      </div>
      <div className="col-span-2 col-start-2 row-start-3 mt-1 md:col-span-1 md:col-start-3 md:row-start-1 md:mt-0">
        <OrderStatusBadge status={order.status} />
      </div>
      <span className="col-start-3 row-start-2 self-start text-right type-label text-fg-muted md:col-start-4 md:row-start-1 md:self-center md:text-left">
        {formatItemCount(order.itemCount)}
      </span>
      <span className="col-start-3 row-start-1 text-right type-figure text-body text-fg md:col-start-5 md:row-start-1">
        {formatMoney(order.grandTotal, { currency: order.currency })}
      </span>
      <ArrowRight
        {...ICON_PROPS}
        className="hidden size-4 text-fg-muted transition-[translate,color] duration-base ease-out group-hover/order:translate-x-1 group-hover/order:text-fg md:col-start-6 md:row-start-1 md:block"
      />
    </li>
  );
}

/** Column heads over the rows from md, like the header of a table on a drawing. Decorative. */
function OrderListHead() {
  return (
    <div aria-hidden="true" className={cn(ROW_GRID, "hidden pb-3 type-label text-fg-muted md:grid")}>
      <span className="col-span-2">Order</span>
      <span>Status</span>
      <span>Items</span>
      <span className="text-right">Total</span>
    </div>
  );
}

export interface OrderListProps {
  orders: readonly OrderSummaryDTO[];
  /** Names the list for screen readers: the id of the heading above it. */
  labelledBy?: string;
  /** Column heads above the rows (from md). */
  hasHead?: boolean;
  className?: string;
}

/** Orders as rows under hairlines, newest first; each row opens the order. */
export function OrderList({ orders, labelledBy, hasHead = false, className }: OrderListProps) {
  return (
    <div className={className}>
      {hasHead ? <OrderListHead /> : null}
      <ul aria-labelledby={labelledBy} className="border-t border-line">
        {orders.map((order) => (
          <OrderRow key={order.id} order={order} />
        ))}
      </ul>
    </div>
  );
}

export interface OrderListSkeletonProps {
  rows?: number;
  /** What screen readers hear while it shows; null when a loading region around it already says so. */
  label?: string | null;
  className?: string;
}

/** Rows in the shape of orders while they stream in. */
export function OrderListSkeleton({ rows = SKELETON_ROWS, label = "Loading your orders", className }: OrderListSkeletonProps) {
  return (
    <div
      role={label ? "status" : undefined}
      aria-hidden={label ? undefined : true}
      className={cn("border-t border-line", className)}
    >
      {label ? <VisuallyHidden>{label}</VisuallyHidden> : null}
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={cn(ROW_GRID, "border-b border-line py-4 md:py-5")}>
          <Skeleton className="row-span-3 aspect-square md:row-span-1" />
          <div className="flex flex-col gap-2 md:col-span-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-40" />
          </div>
          <Skeleton className="h-5 w-16 justify-self-end md:col-start-5" />
        </div>
      ))}
    </div>
  );
}
