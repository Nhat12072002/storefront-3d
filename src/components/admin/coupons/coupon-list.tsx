import { Plus } from "lucide-react";

import {
  AdminListSkeleton,
  DataTable,
  EmptyState,
  FilterBar,
  ListFooter,
  type CountNoun,
  type DataTableColumn,
  type FilterSelect,
  type RawSearchParams,
} from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders/format";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { can } from "@/domain/access/can";
import { DiscountType } from "@/generated/prisma/enums";
import { getCurrentStaff, requirePermission } from "@/lib/auth";
import { COUPON_LIST, COUPON_STATES, type CouponListQuery } from "@/lib/validation/admin/coupons";
import { listAdminCoupons, type AdminCouponRow } from "@/server/admin";

import { COUPON_STATE_LABELS, DISCOUNT_TYPE_LABELS, formatCouponOffer, formatCouponUses, formatCouponWindow } from "./coupon-format";
import { CouponStateBadge } from "./coupon-state-badge";

const COUPON_NOUN: CountNoun = { one: "coupon", other: "coupons" };

const SELECTS: readonly FilterSelect<"state" | "type">[] = [
  {
    name: "state",
    label: "State",
    allLabel: "All states",
    options: COUPON_STATES.map((state) => ({ value: state, label: COUPON_STATE_LABELS[state] })),
  },
  {
    name: "type",
    label: "Kind",
    allLabel: "All kinds",
    options: Object.values(DiscountType).map((type) => ({ value: type, label: DISCOUNT_TYPE_LABELS[type] })),
  },
];

/** Uses over the limit in figures; screen readers hear it in words ("7 uses of 10 allowed"). */
function UsesCell({ coupon }: { coupon: AdminCouponRow }) {
  const uses = formatCouponUses(coupon.usageCount, coupon.usageLimit);
  return (
    <>
      <span aria-hidden="true">{uses.shown}</span>
      <span className="sr-only">{uses.spoken}</span>
    </>
  );
}

const COLUMNS: readonly DataTableColumn<AdminCouponRow>[] = [
  { key: "code", header: "Code", sortKey: "code", className: "type-figure", cell: (coupon) => coupon.code },
  { key: "discount", header: "Discount", cell: (coupon) => formatCouponOffer(coupon) },
  { key: "uses", header: "Uses", sortKey: "uses", isNumeric: true, cell: (coupon) => <UsesCell coupon={coupon} /> },
  // On phones the state says what the days lead to; the days themselves are on the coupon's page.
  { key: "window", header: "Valid", hideBelow: "md", className: "type-figure", cell: (coupon) => formatCouponWindow(coupon) },
  { key: "state", header: "State", cell: (coupon) => <CouponStateBadge state={coupon.state} /> },
  {
    key: "created",
    header: "Created",
    sortKey: "created",
    hideBelow: "lg",
    className: "type-figure",
    cell: (coupon) => <time dateTime={coupon.createdAt}>{formatOrderDate(coupon.createdAt)}</time>,
  },
];

/** `canCreate`: the role holds `coupons.manage`, so the empty list offers the way to a first code. */
function CouponsEmpty({ query, canCreate }: { query: CouponListQuery; canCreate: boolean }) {
  if (!COUPON_LIST.isFiltered(query)) {
    return (
      <EmptyState
        title="No coupons yet"
        description={
          canCreate
            ? "Create a code for shoppers to type at the cart: a percentage, an amount or free shipping."
            : "Codes for shoppers to type at the cart show here once someone creates one."
        }
        action={
          canCreate ? (
            <TextLink href={routes.adminCouponNew()} variant="standalone">
              New coupon
            </TextLink>
          ) : null
        }
      />
    );
  }
  return (
    <EmptyState
      title="No coupons match these filters"
      description="Try another code, or clear the filters to see every coupon."
      action={
        <TextLink href={COUPON_LIST.resetHref(query)} variant="standalone">
          Clear all filters
        </TextLink>
      }
    />
  );
}

/**
 * Every coupon: search by code, state and kind filters, and sorts by code, creation and uses, all
 * bound to the URL. A coupon's state is judged at the time of the request, in the database for the
 * filter and in the row for the badge. Reads the session and the coupons, so it renders under the
 * page's <Suspense>; it needs `coupons.view`.
 */
export async function CouponList({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const staff = await requirePermission("coupons.view");
  const query = COUPON_LIST.parse(await searchParams);
  const result = await listAdminCoupons(query);
  return (
    <>
      <FilterBar
        list={COUPON_LIST}
        query={query}
        label="Filter coupons"
        search={{ label: "Search coupons", placeholder: "Code" }}
        selects={SELECTS}
        total={result.total}
        noun={COUPON_NOUN}
      />
      <DataTable
        caption="Coupons"
        columns={COLUMNS}
        rows={result.items}
        rowKey={(coupon) => coupon.id}
        rowHref={(coupon) => routes.adminCoupon(coupon.id)}
        sort={COUPON_LIST.tableSort(query)}
        empty={<CouponsEmpty query={query} canCreate={can(staff.access, "coupons.manage")} />}
      />
      <ListFooter list={COUPON_LIST} query={query} result={result} noun={COUPON_NOUN} />
    </>
  );
}

export function CouponListSkeleton() {
  return <AdminListSkeleton columns={COLUMNS} label="Loading coupons" selects={SELECTS.length} />;
}

/**
 * The page header's "New coupon", for a role that may create one (`coupons.manage`), else nothing.
 * It hides itself rather than refusing the page: render it under <Suspense fallback={null}>, so the
 * static shell never holds a control only some roles get.
 */
export async function NewCouponLink() {
  const staff = await getCurrentStaff();
  if (!can(staff?.access ?? null, "coupons.manage")) return null;
  return (
    <ButtonLink
      href={routes.adminCouponNew()}
      size="sm"
      isMagnetic={false}
      iconStart={<Plus {...ICON_PROPS} className="size-4" />}
    >
      New coupon
    </ButtonLink>
  );
}
