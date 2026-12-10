import {
  DataTable,
  DataTableSkeleton,
  EmptyState,
  FilterBar,
  formatCount,
  ListFooter,
  type AdminListResult,
  type CountNoun,
  type DataTableColumn,
  type FilterOption,
  type FilterSearch,
  type FilterSelect,
} from "@/components/admin/kit";
import { formatOrderDate, OrderItemThumb, OrderStatusBadge } from "@/components/orders";
import { Skeleton } from "@/components/ui/skeleton";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { FULFILLMENT_STATUS_LABELS, ORDER_STATUS_LABELS } from "@/domain/orders";
import { formatMoney } from "@/lib/money";
import { ORDER_LIST, PLACED_WITHIN_DAYS, type OrderListQuery } from "@/lib/validation/admin/orders";
import type { AdminOrderRow } from "@/server/admin";

import { FulfilmentStatusBadge, PaymentStatusBadge } from "./order-badges";
import { formatOrderTime, PAYMENT_STATUS_LABELS, PLACED_WITHIN_LABELS } from "./order-format";

const ORDER_NOUN: CountNoun = { one: "order", other: "orders" };
/** The row's cut-out tile, in CSS pixels (size-9). */
const THUMB_SIZES = "36px";

const SEARCH: FilterSearch = { label: "Search orders", placeholder: "Number, email or name" };

function optionsOf<TValue extends string>(labels: Readonly<Record<TValue, string>>): FilterOption[] {
  return (Object.entries(labels) as Array<[TValue, string]>).map(([value, label]) => ({ value, label }));
}

const FILTER_SELECTS: ReadonlyArray<FilterSelect<(typeof ORDER_LIST.filterNames)[number]>> = [
  { name: "status", label: "Status", allLabel: "All statuses", options: optionsOf(ORDER_STATUS_LABELS) },
  { name: "payment", label: "Payment", allLabel: "All payments", options: optionsOf(PAYMENT_STATUS_LABELS) },
  { name: "fulfilment", label: "Fulfilment", allLabel: "All parcels", options: optionsOf(FULFILLMENT_STATUS_LABELS) },
  {
    name: "placed",
    label: "Placed",
    allLabel: "Any time",
    options: PLACED_WITHIN_DAYS.map((days) => ({ value: days, label: PLACED_WITHIN_LABELS[days] })),
  },
];

/**
 * Phones keep the order, its date, the customer, the total and the two statuses that drive the
 * work (order and parcel); the frame scrolls for the rest.
 */
const COLUMNS: ReadonlyArray<DataTableColumn<AdminOrderRow>> = [
  {
    key: "number",
    header: "Order",
    sortKey: "number",
    isRowHeader: true,
    cell: (row) => (
      <span className="inline-flex items-center gap-3">
        <span className="relative size-9 shrink-0 overflow-hidden rounded-xs bg-surface">
          <OrderItemThumb src={row.thumbnailUrl} sizes={THUMB_SIZES} />
        </span>
        <span className="type-figure">{row.number}</span>
      </span>
    ),
  },
  {
    key: "placed",
    header: "Placed",
    sortKey: "placed",
    cell: (row) => (
      <time dateTime={row.placedAt} className="flex flex-col">
        <span>{formatOrderDate(row.placedAt)}</span>
        <span className="type-figure text-caption text-fg-muted">{formatOrderTime(row.placedAt)}</span>
      </time>
    ),
  },
  {
    key: "customer",
    header: "Customer",
    cell: (row) => (
      <span className="flex max-w-60 flex-col">
        <span className="truncate text-fg">{row.customerName || "No name given"}</span>
        <span title={row.email} className="truncate text-caption text-fg-muted">
          {row.email}
        </span>
      </span>
    ),
  },
  { key: "items", header: "Items", isNumeric: true, hideBelow: "md", cell: (row) => formatCount(row.itemCount) },
  {
    key: "total",
    header: "Total",
    sortKey: "total",
    isNumeric: true,
    cell: (row) => formatMoney(row.grandTotal, { currency: row.currency }),
  },
  { key: "status", header: "Status", cell: (row) => <OrderStatusBadge status={row.status} /> },
  {
    key: "payment",
    header: "Payment",
    hideBelow: "md",
    cell: (row) => <PaymentStatusBadge status={row.paymentStatus} />,
  },
  {
    key: "fulfilment",
    header: "Fulfilment",
    cell: (row) => <FulfilmentStatusBadge fulfillmentStatus={row.fulfillmentStatus} status={row.status} />,
  },
];

/** Why the list is empty, and the way back to every order when a search or a filter emptied it. */
function OrderListEmpty({ query }: { query: OrderListQuery }) {
  if (!ORDER_LIST.isFiltered(query)) {
    return <EmptyState title="No orders yet" description="Orders show here as soon as a customer checks out." />;
  }
  const hasFilters = ORDER_LIST.filterNames.some((name) => query.filters[name] !== undefined);
  const title = query.q
    ? `No orders match “${query.q}”${hasFilters ? " with these filters" : ""}`
    : "No orders match these filters";
  const description = query.q
    ? "The search looks at order numbers, email addresses and names. Check the spelling, try part of it, or remove a filter."
    : "Remove a filter above to widen the list.";
  return (
    <EmptyState
      label="No match"
      title={title}
      description={description}
      action={
        <TextLink href={ORDER_LIST.resetHref(query)} variant="standalone">
          Show every order
        </TextLink>
      }
    />
  );
}

export interface OrderListViewProps {
  query: OrderListQuery;
  result: AdminListResult<AdminOrderRow>;
}

/** The order list under the page header: the filter bar, the table and its pages. */
export function OrderListView({ query, result }: OrderListViewProps) {
  return (
    <>
      <FilterBar
        list={ORDER_LIST}
        query={query}
        label="Filter orders"
        search={SEARCH}
        selects={FILTER_SELECTS}
        total={result.total}
        noun={ORDER_NOUN}
      />
      <DataTable
        caption="Orders"
        columns={COLUMNS}
        rows={result.items}
        rowKey={(row) => row.id}
        rowHref={(row) => routes.adminOrder(row.id)}
        sort={ORDER_LIST.tableSort(query)}
        empty={<OrderListEmpty query={query} />}
      />
      <ListFooter list={ORDER_LIST} query={query} result={result} noun={ORDER_NOUN} />
    </>
  );
}

/** The filter bar's controls, in place while the list streams in. */
const FILTER_SKELETON_SELECTS = 4;

/** The list's shape while it streams in: the filter bar's fields and the table's heads. */
export function OrderListSkeleton() {
  return (
    <div className="flex flex-col">
      <div aria-hidden="true" className="mb-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-4">
          <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-11 w-full" />
          </div>
          {Array.from({ length: FILTER_SKELETON_SELECTS }, (_, index) => (
            <div key={index} className="flex min-w-0 flex-[1_1_10rem] flex-col gap-2 sm:flex-[0_1_13rem]">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-11 w-full" />
            </div>
          ))}
          <Skeleton className="h-11 w-20" />
        </div>
        <Skeleton className="h-3 w-24" />
      </div>
      <DataTableSkeleton columns={COLUMNS} label="Loading orders" />
    </div>
  );
}
