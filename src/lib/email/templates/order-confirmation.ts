/**
 * Order confirmation email: what was bought, what it cost, where it goes, and a link back to the order.
 * Pure: the checkout service passes the facts of the order that was just placed.
 */
import { SHIPPING_COUNTRIES, STORE } from "@/config/store";
import { formatMoney, type Money } from "@/lib/money";
import type { AddressSnapshot } from "@/types/order";

import { renderEmail } from "../render";

export interface OrderConfirmationLine {
  productName: string;
  variantName: string;
  quantity: number;
  lineTotal: Money;
}

export interface OrderConfirmationEmailInput {
  orderNumber: string;
  firstName: string;
  items: OrderConfirmationLine[];
  currency: string;
  subtotal: Money;
  discountTotal: Money;
  couponCode: string | null;
  shippingMethodName: string;
  shippingTotal: Money;
  taxTotal: Money;
  grandTotal: Money;
  shippingAddress: AddressSnapshot;
  /** e.g. "Estimated delivery 12–15 Dec"; null when there is no estimate. */
  etaLabel: string | null;
  /** True when the demo provider confirmed the order: the email then says no money moved. */
  isDemoPayment: boolean;
  /** Where "View your order" leads: the account order page, or order tracking for guests. */
  orderUrl: string;
}

export interface OrderConfirmationEmail {
  subject: string;
  text: string;
  html: string;
}

function countryName(code: string): string {
  return SHIPPING_COUNTRIES.find((country) => country.code === code)?.name ?? code;
}

function describeAddress(address: AddressSnapshot): string {
  const cityLine = [address.postalCode, address.city, address.region].filter(Boolean).join(" ");
  return [
    `${address.firstName} ${address.lastName}`,
    address.company,
    address.line1,
    address.line2,
    cityLine,
    countryName(address.country),
  ]
    .filter(Boolean)
    .join("\n");
}

function describeTotals(input: OrderConfirmationEmailInput): string {
  const money = (cents: Money): string => formatMoney(cents, { currency: input.currency, trimZeroCents: false });
  const discountLabel = input.couponCode ? `Discount (${input.couponCode})` : "Discount";
  const shipping = input.shippingTotal === 0 ? "Free" : money(input.shippingTotal);
  return [
    `Subtotal: ${money(input.subtotal)}`,
    ...(input.discountTotal > 0 ? [`${discountLabel}: −${money(input.discountTotal)}`] : []),
    `Shipping (${input.shippingMethodName}): ${shipping}`,
    `Tax: ${money(input.taxTotal)}`,
    `Total: ${money(input.grandTotal)}`,
  ].join("\n");
}

export function renderOrderConfirmationEmail(input: OrderConfirmationEmailInput): OrderConfirmationEmail {
  const items = input.items
    .map((item) => {
      const total = formatMoney(item.lineTotal, { currency: input.currency, trimZeroCents: false });
      return `${item.quantity} × ${item.productName} (${item.variantName}): ${total}`;
    })
    .join("\n");
  const paragraphs = [
    `Hi ${input.firstName}, thank you for your order. Here is what you bought.`,
    items,
    describeTotals(input),
    `Shipping to:\n${describeAddress(input.shippingAddress)}`,
    ...(input.etaLabel ? [`${input.etaLabel}. We will email you again when it ships.`] : []),
    ...(input.isDemoPayment ? ["This is a demo order: no payment was taken and nothing will be shipped."] : []),
  ];
  const rendered = renderEmail({
    heading: `Order ${input.orderNumber} is confirmed`,
    paragraphs,
    action: { label: "View your order", url: input.orderUrl },
    footer: `You receive this email because you placed order ${input.orderNumber} at ${STORE.name}.`,
  });
  return { subject: `Your ${STORE.name} order ${input.orderNumber}`, ...rendered };
}
