import "server-only";

import { SHIPPING_COUNTRIES } from "@/config/store";
import type { Prisma } from "@/generated/prisma/client";
import { formatMoney, type Money } from "@/lib/money";
import type { AddressInput } from "@/lib/validation/address";
import { quoteRequestSchema } from "@/lib/validation/cart";
import { SAME_BILLING_ADDRESS, type PlaceOrderData } from "@/lib/validation/checkout";
import type { CartView, QuoteSelection } from "@/server/cart";
import { fail, ok, type ActionResult } from "@/types/action";

/**
 * Turns a priced cart and the checkout form into the order to create, or into the reason it cannot be
 * placed as it stands. Pure apart from its inputs: the cart was priced by the cart service with the
 * rules in src/domain, so checkout charges exactly what the cart showed.
 */
export interface OrderDraftLine {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  variantName: string;
  /** "Product (Variant)", for messages. */
  itemName: string;
  sku: string;
  imageUrl: string | null;
  unitPrice: Money;
  quantity: number;
  lineTotal: Money;
}

export interface OrderDraft {
  cartId: string;
  userId: string | null;
  email: string;
  phone: string | null;
  lines: OrderDraftLine[];
  currency: string;
  subtotal: Money;
  discountTotal: Money;
  shippingTotal: Money;
  taxTotal: Money;
  grandTotal: Money;
  coupon: { code: string; discount: Money; isFreeShipping: boolean } | null;
  shippingMethod: { id: string; name: string };
  /** ISO code of the shipping address, which the method must deliver to. */
  destinationCountry: string;
  shippingAddress: Prisma.InputJsonObject;
  billingAddress: Prisma.InputJsonObject;
  customerNote: string | null;
}

export interface DraftContext {
  cartId: string | null;
  userId: string | null;
}

const EMPTY_CART_MESSAGE = "Your cart is empty. Add something before you check out.";

/** The destination and method to price the order for, normalised like a cart estimate. */
export function selectionFor(data: PlaceOrderData): QuoteSelection {
  const { country, region, postalCode } = data.shippingAddress;
  const parsed = quoteRequestSchema.safeParse({
    destination: { country, region, postalCode },
    shippingMethodCode: data.shippingMethodCode,
  });
  if (parsed.success) return parsed.data;
  return { destination: { country, region: null, postalCode: null }, shippingMethodCode: data.shippingMethodCode };
}

function toJsonAddress(address: AddressInput): Prisma.InputJsonObject {
  return {
    firstName: address.firstName,
    lastName: address.lastName,
    company: address.company,
    line1: address.line1,
    line2: address.line2,
    city: address.city,
    region: address.region,
    postalCode: address.postalCode,
    country: address.country,
    phone: address.phone,
  };
}

function countryName(code: string): string {
  return SHIPPING_COUNTRIES.find((country) => country.code === code)?.name ?? code;
}

/** Why the cart cannot be ordered as it stands, or null. */
function findCartProblem(view: CartView, data: PlaceOrderData): ReturnType<typeof fail> | null {
  if (view.lines.length === 0) return fail("CONFLICT", EMPTY_CART_MESSAGE);
  const blocked = view.lines.find((line) => !line.isPurchasable);
  if (blocked) return fail("OUT_OF_STOCK", blocked.dto.issueMessage ?? EMPTY_CART_MESSAGE);
  // A lowered quantity is only accepted when the shopper confirmably saw it (the total they were shown).
  const reduced = view.lines.find((line) => line.dto.quantity < line.storedQuantity);
  if (reduced && data.expectedTotal === null) {
    return fail("CONFLICT", `${reduced.dto.issueMessage ?? ""} Check your order and place it again.`.trim());
  }
  if (view.coupon.kind === "rejected") return fail("COUPON_INVALID", view.coupon.message);
  return null;
}

function findQuoteProblem(view: CartView, data: PlaceOrderData): ReturnType<typeof fail> | null {
  const country = data.shippingAddress.country;
  if (view.selectedMethod?.code !== data.shippingMethodCode) {
    const message = `This shipping method does not deliver to ${countryName(country)}. Choose another one.`;
    return fail("VALIDATION", message, { shippingMethodCode: [message] });
  }
  if (view.cart.totals.taxTotal === null) {
    const message = "Select a state or province so tax can be calculated.";
    return fail("VALIDATION", message, { "shippingAddress.region": [message] });
  }
  const { grandTotal, currency } = view.cart.totals;
  if (data.expectedTotal !== null && data.expectedTotal !== grandTotal) {
    const total = formatMoney(grandTotal, { currency, trimZeroCents: false });
    return fail(
      "CONFLICT",
      `Your total is now ${total} because prices, stock or shipping changed. Check it and place the order again.`,
    );
  }
  return null;
}

function toDraftLines(view: CartView): OrderDraftLine[] {
  return view.lines.map(({ dto }) => ({
    variantId: dto.variantId,
    productId: dto.productId,
    productSlug: dto.productSlug,
    productName: dto.productName,
    variantName: dto.variantName,
    itemName: `${dto.productName} (${dto.variantName})`,
    sku: dto.sku,
    imageUrl: dto.imageUrl,
    unitPrice: dto.unitPrice,
    quantity: dto.quantity,
    lineTotal: dto.lineTotal,
  }));
}

/** The order to create from a priced cart, or why it cannot be placed. */
export function draftOrder(view: CartView, data: PlaceOrderData, context: DraftContext): ActionResult<OrderDraft> {
  const problem = findCartProblem(view, data) ?? findQuoteProblem(view, data);
  if (problem) return problem;
  const { cart, coupon, selectedMethod } = view;
  if (!context.cartId || !selectedMethod) return fail("CONFLICT", EMPTY_CART_MESSAGE);
  const { totals } = cart;
  return ok({
    cartId: context.cartId,
    userId: context.userId,
    email: data.email,
    phone: data.phone ?? data.shippingAddress.phone,
    lines: toDraftLines(view),
    currency: totals.currency,
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    shippingTotal: totals.shippingTotal ?? 0,
    taxTotal: totals.taxTotal ?? 0,
    grandTotal: totals.grandTotal,
    coupon:
      coupon.kind === "applied"
        ? { code: coupon.coupon.code, discount: coupon.discount, isFreeShipping: coupon.isFreeShipping }
        : null,
    shippingMethod: { id: selectedMethod.id, name: selectedMethod.name },
    destinationCountry: data.shippingAddress.country,
    shippingAddress: toJsonAddress(data.shippingAddress),
    billingAddress: toJsonAddress(
      data.billingAddress === SAME_BILLING_ADDRESS ? data.shippingAddress : data.billingAddress,
    ),
    customerNote: data.customerNote,
  });
}
