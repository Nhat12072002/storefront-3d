import Link from "next/link";
import type { ReactNode } from "react";

import { AddressLines } from "@/components/account/dashboard/address-lines";
import { DataTable, DefinitionList, LIST_PARAMS, Panel, StatusBadge, type DataTableColumn } from "@/components/admin/kit";
import { RatingStars } from "@/components/commerce/rating-stars";
import { formatOrderDate, formatOrderDateTime, OrderStatusBadge } from "@/components/orders";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { formatMoney } from "@/lib/money";
import type {
  AdminCustomerDetail,
  AdminCustomerOrder,
  AdminCustomerProfile,
  AdminCustomerReview,
  AdminCustomerSession,
} from "@/server/admin";
import type { AddressDTO } from "@/types/account";

import { customerName, describeDevice, REVIEW_STATUS_WORDS } from "./customer-format";

/** A fact that links out (the email): blueprint, underlined, like the links in the other sheets' facts. */
const INLINE_LINK_CLASSES =
  "text-accent underline decoration-current/35 decoration-1 underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current";

/** A record named in a list (a reviewed product): ink, underlined on hover, like a table's row link. */
const INK_LINK_CLASSES =
  "font-medium text-fg underline decoration-transparent underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current";

/** The "@" stays readable; the rest is encoded, "+" included, which some mail programs read as a space. */
function mailtoHref(email: string): string {
  return `mailto:${encodeURIComponent(email).replace("%40", "@")}`;
}

/** The props every panel of the sheet takes: its heading id (unique per page instance) and its number. */
interface SheetPanelProps {
  id: string;
  index: number;
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-fg-muted">{children}</span>;
}

/** "The 20 most recent of 23 orders": said under a panel that shows only the latest records. */
function LatestNote({ shown, total, noun }: { shown: number; total: number; noun: string }) {
  if (total <= shown) return null;
  return (
    <p className="mt-4 type-label text-fg-muted">
      The {shown} most recent of {total} {noun}
    </p>
  );
}

/** The empty state of a panel: one quiet sentence, in the dashed line of what is not there. */
function NothingYet({ children }: { children: ReactNode }) {
  return <p className="border border-dashed border-line-strong px-4 py-6 text-small text-fg-muted">{children}</p>;
}

function DateTime({ iso, isDateOnly = false }: { iso: string; isDateOnly?: boolean }) {
  return <time dateTime={iso}>{isDateOnly ? formatOrderDate(iso) : formatOrderDateTime(iso)}</time>;
}

export function ProfilePanel({ profile, id, index }: SheetPanelProps & { profile: AdminCustomerProfile }) {
  return (
    <Panel title="Profile" id={id} index={index}>
      <DefinitionList
        items={[
          { term: "Name", value: customerName(profile) },
          {
            term: "Email",
            value: (
              <a href={mailtoHref(profile.email)} className={INLINE_LINK_CLASSES}>
                {profile.email}
              </a>
            ),
          },
          { term: "Phone", value: profile.phone ?? <Muted>Not given</Muted>, isFigure: profile.phone !== null },
          { term: "Joined", value: <DateTime iso={profile.createdAt} isDateOnly />, isFigure: true },
          {
            term: "Last sign-in",
            value: profile.lastLoginAt ? <DateTime iso={profile.lastLoginAt} /> : <Muted>Not recorded</Muted>,
            isFigure: profile.lastLoginAt !== null,
          },
          { term: "Newsletter", value: profile.marketingOptIn ? "Opted in" : <Muted>Not opted in</Muted> },
        ]}
      />
    </Panel>
  );
}

const ORDER_COLUMNS: readonly DataTableColumn<AdminCustomerOrder>[] = [
  { key: "number", header: "Order", className: "type-figure", cell: (order) => order.number },
  {
    key: "placed",
    header: "Placed",
    hideBelow: "md",
    className: "type-figure",
    cell: (order) => <DateTime iso={order.placedAt} isDateOnly />,
  },
  { key: "status", header: "Status", cell: (order) => <OrderStatusBadge status={order.status} /> },
  {
    key: "total",
    header: "Total",
    isNumeric: true,
    cell: (order) => formatMoney(order.grandTotal, { currency: order.currency }),
  },
];

/** Every order placed with the customer's email, guest checkouts included: the order list searched by it. */
function ordersByEmailHref(email: string): string {
  return `${routes.adminOrders()}?${new URLSearchParams({ [LIST_PARAMS.q]: email })}`;
}

export interface OrdersPanelProps extends SheetPanelProps {
  customer: AdminCustomerDetail;
  /** The role may open orders (`orders.view`): rows link to the order sheets and the order search. */
  canOpenOrders: boolean;
}

export function OrdersPanel({ customer, canOpenOrders, id, index }: OrdersPanelProps) {
  const { orders, profile } = customer;
  return (
    <Panel
      title="Orders"
      id={id}
      index={index}
      actions={
        canOpenOrders ? (
          <TextLink href={ordersByEmailHref(profile.email)} variant="quiet" className="px-2 text-small">
            Search by email
          </TextLink>
        ) : null
      }
    >
      <DataTable
        caption={`Orders of ${customerName(profile)}`}
        columns={ORDER_COLUMNS}
        rows={orders.items}
        rowKey={(order) => order.id}
        rowHref={canOpenOrders ? (order) => routes.adminOrder(order.id) : undefined}
        empty={<NothingYet>No orders on this account yet. Guest checkouts with the same email are not linked to it.</NothingYet>}
      />
      <LatestNote shown={orders.items.length} total={orders.total} noun="orders" />
    </Panel>
  );
}

/** Which defaults an address holds: checkout offers these first. */
function defaultsNote(address: AddressDTO): string | null {
  if (address.isDefaultShipping && address.isDefaultBilling) return "Default for shipping and billing";
  if (address.isDefaultShipping) return "Default for shipping";
  if (address.isDefaultBilling) return "Default for billing";
  return null;
}

export function AddressesPanel({ addresses, id, index }: SheetPanelProps & { addresses: AddressDTO[] }) {
  return (
    <Panel title="Saved addresses" id={id} index={index}>
      {addresses.length === 0 ? (
        <NothingYet>No saved addresses. Checkout asks for one with every order.</NothingYet>
      ) : (
        // Two across when the panel is wide (one column of the page), one in the sheet's narrow side column.
        <div className="@container">
          <ul className="grid gap-6 @md:grid-cols-2">
            {addresses.map((address) => {
              const note = defaultsNote(address);
              return (
                <li key={address.id} className="flex flex-col gap-3">
                  {address.label ? <p className="type-label text-fg-muted">{address.label}</p> : null}
                  <AddressLines address={address} hasPhone className="text-small" />
                  {note ? <p className="type-label text-accent">{note}</p> : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}

/** `canOpenProducts`: the role may open products (`products.view`), so the product name links to its sheet. */
function ReviewItem({ review, canOpenProducts }: { review: AdminCustomerReview; canOpenProducts: boolean }) {
  const status = REVIEW_STATUS_WORDS[review.status];
  return (
    <li className="flex flex-col gap-2 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {canOpenProducts ? (
          <Link href={routes.adminProduct(review.product.id)} className={`text-small ${INK_LINK_CLASSES}`}>
            {review.product.name}
          </Link>
        ) : (
          <span className="text-small font-medium text-fg">{review.product.name}</span>
        )}
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>
      <p className="text-small text-fg">{review.title}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <RatingStars value={review.rating} />
        <span className="type-label text-fg-muted">
          <DateTime iso={review.createdAt} isDateOnly />
        </span>
      </div>
    </li>
  );
}

export interface ReviewsPanelProps extends SheetPanelProps {
  reviews: AdminCustomerDetail["reviews"];
  /** The role may open products (`products.view`): each review links to its product's sheet. */
  canOpenProducts: boolean;
}

export function ReviewsPanel({ reviews, canOpenProducts, id, index }: ReviewsPanelProps) {
  return (
    <Panel title="Reviews" id={id} index={index}>
      {reviews.items.length === 0 ? (
        <NothingYet>No reviews written yet.</NothingYet>
      ) : (
        <ul>
          {reviews.items.map((review) => (
            <ReviewItem key={review.id} review={review} canOpenProducts={canOpenProducts} />
          ))}
        </ul>
      )}
      <LatestNote shown={reviews.items.length} total={reviews.total} noun="reviews" />
    </Panel>
  );
}

/** "Last active" moves once a day at most, so it is a day; the sign-in keeps its time. */
const SESSION_COLUMNS: readonly DataTableColumn<AdminCustomerSession>[] = [
  { key: "device", header: "Device", cell: (session) => describeDevice(session.userAgent) },
  { key: "signedIn", header: "Signed in", className: "type-figure", cell: (session) => <DateTime iso={session.createdAt} /> },
  {
    key: "lastSeen",
    header: "Last active",
    className: "type-figure",
    cell: (session) => <DateTime iso={session.lastSeenAt} isDateOnly />,
  },
  {
    key: "expires",
    header: "Ends",
    hideBelow: "md",
    className: "type-figure",
    cell: (session) => <DateTime iso={session.expiresAt} isDateOnly />,
  },
];

export interface SessionsPanelProps extends SheetPanelProps {
  sessions: AdminCustomerDetail["sessions"];
  name: string;
}

export function SessionsPanel({ sessions, name, id, index }: SessionsPanelProps) {
  return (
    <Panel title="Signed-in devices" id={id} index={index}>
      <div className="flex flex-col gap-4">
        <p className="max-w-[64ch] text-small text-fg-muted">
          A device stays signed in for 30 days after it was last used. “Last active” moves at most once a day.
        </p>
        <DataTable
          caption={`Devices ${name} is signed in on`}
          columns={SESSION_COLUMNS}
          rows={sessions.items}
          rowKey={(session) => session.id}
          empty={<NothingYet>Not signed in on any device.</NothingYet>}
        />
        <LatestNote shown={sessions.items.length} total={sessions.total} noun="devices" />
      </div>
    </Panel>
  );
}
