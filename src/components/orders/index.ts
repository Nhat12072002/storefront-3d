/**
 * Order presentation shared by the account pages, checkout confirmation and order tracking.
 * Pure presentation over the DTOs in src/types/order.ts: no data fetching, safe in Server and Client
 * Components.
 *
 *   <OrderStatusBadge status={order.status} />
 *   <OrderTimeline steps={tracking.steps} etaLabel={tracking.etaLabel} events={order.events} />
 *   <OrderItemsList items={order.items} currency={order.currency} tileGround="surface" />
 *   <OrderTotals order={order} />   // OrderDetailDTO: full ledger; OrderSummaryDTO: items + total
 *   <OrderTrackingView tracking={tracking} isActivityShown />   // all of the above, for one order
 */
export { OrderStatusBadge, type OrderStatusBadgeProps } from "./order-status-badge";
export { OrderTimeline, type OrderTimelineProps } from "./order-timeline";
export { OrderItemsList, type OrderItemsListProps } from "./order-items-list";
export { OrderItemThumb, type OrderItemThumbProps } from "./order-item-thumb";
export { OrderTotals, type OrderTotalsProps } from "./order-totals";
export { OrderTrackingView, type OrderTrackingViewProps } from "./order-tracking-view";
export { formatItemCount, formatOrderDate, formatOrderDateTime, formatShortDate } from "./format";
