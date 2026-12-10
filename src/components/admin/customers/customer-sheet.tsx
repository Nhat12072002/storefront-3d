import { LogOut } from "lucide-react";
import { notFound } from "next/navigation";

import { signOutCustomerEverywhereAction } from "@/actions/admin/customers";
import {
  AdminPageHeader,
  AdminPageHeaderSkeleton,
  ConfirmDialog,
  formatCount,
  formatCountNoun,
  StatGrid,
  StatGridSkeleton,
  StatTile,
  StatusBadge,
  type CountNoun,
} from "@/components/admin/kit";
import { formatOrderDate } from "@/components/orders";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { getAdminCustomer, type AdminCustomerDetail, type AdminCustomerFigures } from "@/server/admin";

import { customerName, ROLE_LABELS, ROLE_TONES } from "./customer-format";
import { AddressesPanel, OrdersPanel, ProfilePanel, ReviewsPanel, SessionsPanel } from "./customer-panels";

/**
 * Person on the left (who, where), what they did on the right, one column on phones and tablets;
 * the devices table runs the full width under both, where its dates fit without scrolling.
 */
const COLUMNS_CLASSES = "grid items-start gap-6 xl:grid-cols-[minmax(20rem,5fr)_minmax(0,7fr)] xl:gap-8";
const COLUMN_CLASSES = "flex min-w-0 flex-col gap-6 xl:gap-8";

const PAID_ORDER_NOUN: CountNoun = { one: "paid order", other: "paid orders" };
const SESSION_NOUN: CountNoun = { one: "session", other: "sessions" };

/** The account's figures: what they ordered and what it came to, spend counting paid orders only. */
function CustomerFigures({ figures, name }: { figures: AdminCustomerFigures; name: string }) {
  const { lastOrderAt, averageOrder } = figures;
  return (
    <StatGrid label={`Figures of ${name}`} columns={3}>
      <StatTile
        label="Orders"
        value={formatCount(figures.orderCount)}
        note={
          lastOrderAt ? (
            <>
              Last on <time dateTime={lastOrderAt}>{formatOrderDate(lastOrderAt)}</time>, paid or not.
            </>
          ) : (
            "None placed yet."
          )
        }
      />
      <StatTile label="Lifetime spend" value={formatMoney(figures.totalSpent)} note="Paid orders, tax and shipping in." />
      <StatTile
        label="Average order"
        value={averageOrder === null ? "—" : formatMoney(averageOrder)}
        note={averageOrder === null ? "No paid orders yet." : `Over ${formatCountNoun(figures.paidOrderCount, PAID_ORDER_NOUN)}.`}
      />
    </StatGrid>
  );
}

/** Ends every session of the customer at once: for a lost phone, a shared computer, a worried customer. */
function SignOutEverywhere({ customer, name }: { customer: AdminCustomerDetail; name: string }) {
  const sessions = formatCountNoun(customer.sessions.total, SESSION_NOUN);
  return (
    <ConfirmDialog
      triggerLabel="Sign out everywhere"
      triggerIcon={<LogOut {...ICON_PROPS} className="size-4" />}
      title={`Sign ${name} out of every device?`}
      description={`Their ${sessions} ${customer.sessions.total === 1 ? "ends" : "end"} at once. Their account, orders and saved addresses stay as they are, and they can sign in again with their password.`}
      confirmLabel="Sign out everywhere"
      action={signOutCustomerEverywhereAction.bind(null, customer.profile.id)}
    />
  );
}

/**
 * One account: who they are, what they ordered and spent, where they ship, what they reviewed and
 * where they are signed in. Reads the session, the id and the account, so it renders under the page's
 * <Suspense>; an unknown id is the admin's not-found page. The one action, signing the customer out
 * everywhere, is not offered on the admin's own account, nor when no device is signed in.
 */
export async function CustomerSheet({ params }: { params: Promise<{ userId: string }> }) {
  const admin = await requireAdmin();
  const { userId } = await params;
  const customer = await getAdminCustomer(userId);
  if (!customer) notFound();

  const { profile } = customer;
  const name = customerName(profile);
  const isSelf = admin.id === profile.id;
  const idPrefix = `customer-${profile.id}`;
  return (
    <>
      <AdminPageHeader
        section="customers"
        crumbs={[{ label: name }]}
        title={name}
        meta={<StatusBadge tone={ROLE_TONES[profile.role]}>{ROLE_LABELS[profile.role]}</StatusBadge>}
        lead={
          <>
            <span className="wrap-anywhere">{profile.email}</span> · joined{" "}
            <time dateTime={profile.createdAt}>{formatOrderDate(profile.createdAt)}</time>
          </>
        }
        actions={!isSelf && customer.sessions.total > 0 ? <SignOutEverywhere customer={customer} name={name} /> : null}
      />
      <div className="flex flex-col gap-8 lg:gap-10">
        <CustomerFigures figures={customer.figures} name={name} />
        <div className={COLUMNS_CLASSES}>
          <div className={COLUMN_CLASSES}>
            <ProfilePanel profile={profile} id={`${idPrefix}-profile`} index={1} />
            <AddressesPanel addresses={customer.addresses} id={`${idPrefix}-addresses`} index={2} />
          </div>
          <div className={COLUMN_CLASSES}>
            <OrdersPanel customer={customer} id={`${idPrefix}-orders`} index={3} />
            <ReviewsPanel reviews={customer.reviews} id={`${idPrefix}-reviews`} index={4} />
          </div>
        </div>
        <SessionsPanel sessions={customer.sessions} name={name} isSelf={isSelf} id={`${idPrefix}-sessions`} index={5} />
      </div>
    </>
  );
}

function PanelFrameSkeleton({ lines }: { lines: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 border border-line p-4 md:p-5">
      <Skeleton className="h-3 w-24" />
      {Array.from({ length: lines }, (_, line) => (
        <Skeleton key={line} className={line === 0 ? "mt-3 h-4 w-full" : "h-4 w-4/5"} />
      ))}
    </div>
  );
}

/** The sheet while it loads: the trail back to the list at once, then the figures and the panels' frames. */
export function CustomerSheetSkeleton() {
  return (
    <>
      <AdminPageHeaderSkeleton section="customers" hasLead />
      <div role="status" className="flex flex-col gap-8 lg:gap-10">
        <span className="sr-only">Loading the customer</span>
        <StatGridSkeleton tiles={3} columns={3} />
        <div className={COLUMNS_CLASSES}>
          <div className={COLUMN_CLASSES}>
            <PanelFrameSkeleton lines={6} />
            <PanelFrameSkeleton lines={3} />
          </div>
          <div className={COLUMN_CLASSES}>
            <PanelFrameSkeleton lines={5} />
            <PanelFrameSkeleton lines={3} />
          </div>
        </div>
      </div>
    </>
  );
}
