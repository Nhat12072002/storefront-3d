import {
  AdminListSkeleton,
  DataTable,
  EmptyState,
  FilterBar,
  formatCount,
  ListFooter,
  StatusBadge,
  type CountNoun,
  type DataTableColumn,
  type FilterSelect,
  type RawSearchParams,
} from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders/format";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { Role } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { CUSTOMER_LIST, type CustomerListQuery } from "@/lib/validation/admin/customers";
import { listAdminCustomers } from "@/server/admin";
import type { CustomerSummaryDTO } from "@/types/account";

import { customerName, ROLE_LABELS, ROLE_TONES } from "./customer-format";

const CUSTOMER_NOUN: CountNoun = { one: "customer", other: "customers" };

const SELECTS: readonly FilterSelect<"role" | "newsletter" | "ordered">[] = [
  {
    name: "role",
    label: "Role",
    allLabel: "All roles",
    options: [
      { value: Role.CUSTOMER, label: "Customers" },
      { value: Role.ADMIN, label: "Admins" },
    ],
  },
  {
    name: "newsletter",
    label: "Newsletter",
    allLabel: "Everyone",
    options: [
      { value: "yes", label: "Opted in" },
      { value: "no", label: "Not opted in" },
    ],
  },
  {
    name: "ordered",
    label: "Orders",
    allLabel: "Everyone",
    options: [
      { value: "yes", label: "Has ordered" },
      { value: "no", label: "Never ordered" },
    ],
  },
];

function NameCell({ customer }: { customer: CustomerSummaryDTO }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span>{customerName(customer)}</span>
      {customer.role === Role.ADMIN ? <StatusBadge tone={ROLE_TONES[customer.role]}>{ROLE_LABELS[customer.role]}</StatusBadge> : null}
    </span>
  );
}

function DateCell({ iso }: { iso: string }) {
  return <time dateTime={iso}>{formatOrderDate(iso)}</time>;
}

const COLUMNS: readonly DataTableColumn<CustomerSummaryDTO>[] = [
  { key: "name", header: "Name", cell: (customer) => <NameCell customer={customer} /> },
  { key: "email", header: "Email", cell: (customer) => <span className="text-fg-muted">{customer.email}</span> },
  {
    key: "joined",
    header: "Joined",
    sortKey: "joined",
    hideBelow: "lg",
    className: "type-figure",
    cell: (customer) => <DateCell iso={customer.createdAt} />,
  },
  { key: "orders", header: "Orders", sortKey: "orders", isNumeric: true, cell: (customer) => formatCount(customer.orderCount) },
  {
    key: "spend",
    header: "Lifetime spend",
    sortKey: "spend",
    isNumeric: true,
    cell: (customer) => (customer.totalSpent > 0 ? formatMoney(customer.totalSpent) : <span className="text-fg-muted">{formatMoney(0)}</span>),
  },
  {
    key: "lastOrder",
    header: "Last order",
    sortKey: "lastOrder",
    className: "type-figure",
    cell: (customer) => (customer.lastOrderAt ? <DateCell iso={customer.lastOrderAt} /> : <span className="text-fg-muted">Never</span>),
  },
];

function CustomersEmpty({ query }: { query: CustomerListQuery }) {
  if (!CUSTOMER_LIST.isFiltered(query)) {
    return <EmptyState title="No customers yet" description="Accounts appear here as soon as people sign up in the store." />;
  }
  return (
    <EmptyState
      title="No customers match these filters"
      description="Try another name or email, or clear the filters to see everyone."
      action={
        <TextLink href={CUSTOMER_LIST.resetHref(query)} variant="standalone">
          Clear all filters
        </TextLink>
      }
    />
  );
}

/**
 * Everyone with an account: search by name or email, role, newsletter and order filters, and sorts
 * by joining date, orders, spend and last order, all bound to the URL. Reads the session and the
 * accounts, so it renders under the page's <Suspense>.
 */
export async function CustomerList({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requireAdmin();
  const query = CUSTOMER_LIST.parse(await searchParams);
  const result = await listAdminCustomers(query);
  return (
    <>
      <FilterBar
        list={CUSTOMER_LIST}
        query={query}
        label="Filter customers"
        search={{ label: "Search customers", placeholder: "Name or email" }}
        selects={SELECTS}
        total={result.total}
        noun={CUSTOMER_NOUN}
      />
      <DataTable
        caption="Customers"
        columns={COLUMNS}
        rows={result.items}
        rowKey={(customer) => customer.id}
        rowHref={(customer) => routes.adminCustomer(customer.id)}
        sort={CUSTOMER_LIST.tableSort(query)}
        empty={<CustomersEmpty query={query} />}
      />
      <ListFooter list={CUSTOMER_LIST} query={query} result={result} noun={CUSTOMER_NOUN} />
    </>
  );
}

export function CustomerListSkeleton() {
  return <AdminListSkeleton columns={COLUMNS} label="Loading customers" selects={SELECTS.length} />;
}
