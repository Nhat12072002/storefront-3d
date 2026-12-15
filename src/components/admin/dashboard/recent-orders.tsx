import {
  DataTable,
  DataTableSkeleton,
  EmptyState,
  Panel,
  type DataTableColumn,
  type DataTableColumnShape,
} from "@/components/admin/kit";
import { formatOrderDate, OrderStatusBadge } from "@/components/orders";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { formatMoney } from "@/lib/money";
import { getRecentOrders, RECENT_ORDER_LIMIT, type RecentOrder } from "@/server/admin";

import { formatTimeOfDay } from "./format";

const PANEL_ID = "overview-recent-orders";
const PANEL_TITLE = "Recent orders";

/**
 * Phones keep the order, its state and its total, which fit without scrolling; the customer joins
 * from md and the date from lg. The date sits over its time, like the order list's.
 */
const COLUMNS: readonly DataTableColumn<RecentOrder>[] = [
  { key: "number", header: "Order", isRowHeader: true, cell: (order) => <span className="type-figure">{order.number}</span> },
  {
    key: "customer",
    header: "Customer",
    hideBelow: "md",
    cell: (order) => (
      <span title={order.email} className="block max-w-56 truncate">
        {order.customerName || order.email}
      </span>
    ),
  },
  { key: "status", header: "Status", cell: (order) => <OrderStatusBadge status={order.status} /> },
  {
    key: "placed",
    header: "Placed",
    hideBelow: "lg",
    cell: (order) => (
      <time dateTime={order.placedAt} className="flex flex-col">
        <span>{formatOrderDate(order.placedAt)}</span>
        <span className="type-figure text-caption text-fg-muted">{formatTimeOfDay(order.placedAt)}</span>
      </time>
    ),
  },
  {
    key: "total",
    header: "Total",
    isNumeric: true,
    cell: (order) => formatMoney(order.grandTotal, { currency: order.currency }),
  },
];

const SKELETON_COLUMNS: readonly DataTableColumnShape[] = COLUMNS;

function AllOrdersLink() {
  return (
    <TextLink href={routes.adminOrders()} variant="quiet" className="mr-2 text-small">
      All orders
    </TextLink>
  );
}

export interface RecentOrdersProps {
  /** The panel's number on the overview, by what shows. */
  index: number;
}

/**
 * The last orders placed, whatever their state, each row opening the order. Needs orders.view, which
 * the read checks, and which opens every link here. Reads the session and the orders, so it streams
 * in under its own <Suspense>.
 */
export async function RecentOrders({ index }: RecentOrdersProps) {
  const orders = await getRecentOrders();
  return (
    <Panel id={PANEL_ID} index={index} title={PANEL_TITLE} actions={<AllOrdersLink />}>
      <DataTable
        caption={`The ${RECENT_ORDER_LIMIT} most recent orders`}
        columns={COLUMNS}
        rows={orders}
        rowKey={(order) => order.id}
        rowHref={(order) => routes.adminOrder(order.id)}
        empty={
          <EmptyState
            label="No orders yet"
            title="Nobody has placed an order."
            description="Orders show here the moment they are placed, paid or not."
          />
        }
      />
    </Panel>
  );
}

/** The panel and its rows while the orders stream in. */
export function RecentOrdersSkeleton({ index }: RecentOrdersProps) {
  return (
    <Panel index={index} title={PANEL_TITLE} actions={<AllOrdersLink />}>
      <DataTableSkeleton columns={SKELETON_COLUMNS} label="Loading the recent orders" rows={RECENT_ORDER_LIMIT} />
    </Panel>
  );
}
