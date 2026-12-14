import type { ReactNode } from "react";

import { DefinitionList, Panel, type DefinitionItem } from "@/components/admin/kit";
import { countryName } from "@/components/checkout/form-values";
import { formatOrderDate, formatOrderDateTime } from "@/components/orders";
import { TextLink } from "@/components/ui/text-link";
import { hasRegionList } from "@/config/regions";
import { routes } from "@/config/routes";
import { formatMoney } from "@/lib/money";
import type { AdminOrderSheet } from "@/server/admin";
import type { AddressSnapshot } from "@/types/order";

import { PaymentStatusBadge } from "./order-badges";
import { PAYMENT_PROVIDER_LABELS } from "./order-format";

/** A link inside a fact: blueprint, underlined. */
const INLINE_LINK_CLASSES =
  "text-accent underline decoration-current/35 decoration-1 underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current";

/** The "@" stays readable; the rest is encoded, a "+" included, which some mail programs read as a space. */
function mailtoHref(email: string): string {
  return `mailto:${encodeURIComponent(email).replace("%40", "@")}`;
}

/**
 * The postal lines of an address snapshot, the way the country writes them: city, region and postal
 * code on one line in the US, Canada and Australia; elsewhere the postal code leads and a free-text
 * region follows. The order pages of the store write them the same way.
 */
function addressLines(address: AddressSnapshot): string[] {
  const hasRegionCode = hasRegionList(address.country);
  const locality = hasRegionCode
    ? [[address.city, address.region].filter(Boolean).join(", "), address.postalCode].filter(Boolean).join(" ")
    : [address.postalCode, address.city].filter(Boolean).join(" ");
  return [
    address.company,
    address.line1,
    address.line2,
    locality,
    hasRegionCode ? null : address.region,
    countryName(address.country),
  ].filter((line): line is string => Boolean(line));
}

function OrderAddress({ address }: { address: AddressSnapshot }) {
  return (
    <address className="flex flex-col text-small not-italic">
      <span className="text-fg">{`${address.firstName} ${address.lastName}`.trim()}</span>
      {addressLines(address).map((line, index) => (
        <span key={`${index}-${line}`} className="text-fg-muted">
          {line}
        </span>
      ))}
    </address>
  );
}

const ADDRESS_FIELDS = [
  "firstName",
  "lastName",
  "company",
  "line1",
  "line2",
  "city",
  "region",
  "postalCode",
  "country",
] as const satisfies ReadonlyArray<keyof AddressSnapshot>;

/** Same postal address: the phone is not part of it, and a missing line equals an empty one. */
function isSameAddress(a: AddressSnapshot, b: AddressSnapshot): boolean {
  return ADDRESS_FIELDS.every((field) => (a[field] ?? "") === (b[field] ?? ""));
}

interface FactsPanelProps {
  sheet: AdminOrderSheet;
  /** Id of the panel's heading, unique per page instance. */
  id: string;
  index: number;
}

/**
 * The link to the account behind the order, as the role allows: a customer's sheet, or a staff
 * account's sheet in Users (staff are not customers). Null for a guest, or without the area's key.
 */
function accountLink({ account, allowed }: AdminOrderSheet): ReactNode {
  if (!account || !allowed.openAccount) return null;
  const isStaff = allowed.openAccount === "staff";
  return (
    <TextLink
      href={isStaff ? routes.adminUser(account.id) : routes.adminCustomer(account.id)}
      variant="quiet"
      className="px-2 text-small"
    >
      {isStaff ? "View account" : "View customer"}
    </TextLink>
  );
}

/** Who ordered: the account behind the order (linked, as the role allows) or a guest, and how to reach them. */
export function OrderCustomerPanel({ sheet, id, index }: FactsPanelProps) {
  const { order, account } = sheet;
  const name = account?.name || `${order.shippingAddress.firstName} ${order.shippingAddress.lastName}`.trim();
  const phone = order.phone ?? order.shippingAddress.phone ?? null;
  const items: DefinitionItem[] = [
    { term: "Name", value: name || "Not given" },
    {
      term: "Email",
      value: (
        <a href={mailtoHref(order.email)} className={INLINE_LINK_CLASSES}>
          {order.email}
        </a>
      ),
    },
    { term: "Phone", value: phone ?? <span className="text-fg-muted">Not given</span>, isFigure: Boolean(phone) },
    { term: "Checkout", value: account ? "Signed in to an account" : "As a guest" },
  ];
  return (
    <Panel title="Customer" id={id} index={index} actions={accountLink(sheet)}>
      <DefinitionList items={items} />
    </Panel>
  );
}

/** Where the parcel goes, how it travels, and the carrier's facts once it has left. */
export function OrderShippingPanel({ sheet, id, index }: FactsPanelProps) {
  const { order } = sheet;
  const items: DefinitionItem[] = [
    { term: "Method", value: order.shippingMethodName },
    ...(order.carrier ? [{ term: "Carrier", value: order.carrier }] : []),
    ...(order.trackingNumber ? [{ term: "Tracking", value: order.trackingNumber, isFigure: true }] : []),
    ...(order.shippedAt ? [{ term: "Shipped", value: formatOrderDate(order.shippedAt), isFigure: true }] : []),
    ...(order.deliveredAt ? [{ term: "Delivered", value: formatOrderDate(order.deliveredAt), isFigure: true }] : []),
  ];
  return (
    <Panel title="Shipping" id={id} index={index} bodyClassName="flex flex-col gap-5">
      <OrderAddress address={order.shippingAddress} />
      <DefinitionList items={items} className="border-t border-line pt-4" />
    </Panel>
  );
}

/** Where the invoice goes, said in a line when it is the shipping address. */
export function OrderBillingPanel({ sheet, id, index }: FactsPanelProps) {
  const { order } = sheet;
  return (
    <Panel title="Billing" id={id} index={index}>
      {isSameAddress(order.billingAddress, order.shippingAddress) ? (
        <p className="text-small text-fg-muted">Same as the shipping address.</p>
      ) : (
        <OrderAddress address={order.billingAddress} />
      )}
    </Panel>
  );
}

/** Every payment attempt, newest first: provider, state, amount, when, and why one failed. */
export function OrderPaymentPanel({ sheet, id, index }: FactsPanelProps) {
  const { order, payments } = sheet;
  return (
    <Panel title="Payment" id={id} index={index} bodyClassName="flex flex-col gap-4">
      {payments.length === 0 ? (
        <p className="text-small text-fg-muted">No payment was started for this order.</p>
      ) : (
        <ul className="divide-y divide-line">
          {payments.map((payment) => (
            <li key={payment.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span className="text-small text-fg">
                  {PAYMENT_PROVIDER_LABELS[payment.provider]}
                  {payment.method && payment.provider !== "DEMO" ? (
                    <span className="text-fg-muted"> · {payment.method}</span>
                  ) : null}
                </span>
                <PaymentStatusBadge status={payment.status} />
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <time dateTime={payment.createdAt} className="type-figure text-caption text-fg-muted">
                  {formatOrderDateTime(payment.createdAt)}
                </time>
                <span className="type-figure text-small text-fg">
                  {formatMoney(payment.amount, { currency: payment.currency })}
                </span>
              </div>
              {payment.failureReason ? <p className="text-caption text-error">{payment.failureReason}</p> : null}
            </li>
          ))}
        </ul>
      )}
      {order.isDemoPayment ? (
        <p className="border-t border-line pt-4 text-caption text-fg-muted">
          A demo payment: no card is charged and no money moves, whatever its status.
        </p>
      ) : null}
    </Panel>
  );
}
