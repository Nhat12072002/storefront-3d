import "server-only";

import { STORE } from "@/config/store";
import { computeCartTotals, sumLines, type PricingCoupon } from "@/domain/pricing";
import { lowestFreeShippingThreshold, type ShippingPriceContext } from "@/domain/shipping";
import type { CartDTO, CartQuoteDTO, CartTotalsDTO, ShippingDestination } from "@/types/cart";

import type { CartRow } from "./cart-rows";
import { checkCoupon, toAppliedCouponDTO, type CouponCheck } from "./coupons";
import { priceCartLine, toPricingLines, type PricedLine } from "./lines";
import type { QuoteSelection } from "./quote-selection";
import {
  getActiveShippingMethods,
  methodsForCountry,
  toShippingMethodDTO,
  type ShippingMethodRecord,
} from "./shipping-methods";

/**
 * The priced cart: every stored line re-checked against live stock and prices, the coupon evaluated,
 * shipping and tax estimated for the chosen destination, all through the rules in src/domain.
 * The cart read, the cart actions and checkout all build their answer here, so they always agree.
 */
export interface CartViewOptions {
  /** Email the coupon's per-customer limit is counted for: the customer's, the checkout email, or null. */
  email: string | null;
  selection: QuoteSelection;
  now: Date;
}

export interface CartView {
  cart: CartDTO;
  quote: CartQuoteDTO;
  lines: PricedLine[];
  coupon: CouponCheck;
  /** Methods that deliver to the destination; empty while there is no destination. */
  availableMethods: ShippingMethodRecord[];
  /** The chosen method, else the first one that delivers to the destination; null without a destination. */
  selectedMethod: ShippingMethodRecord | null;
}

interface ShippingChoice {
  destination: ShippingDestination | null;
  available: ShippingMethodRecord[];
  selected: ShippingMethodRecord | null;
}

function chooseShipping(methods: readonly ShippingMethodRecord[], selection: QuoteSelection): ShippingChoice {
  const { destination } = selection;
  if (!destination) return { destination: null, available: [], selected: null };
  const available = methodsForCountry(methods, destination.country);
  const selected = available.find((method) => method.code === selection.shippingMethodCode) ?? available[0] ?? null;
  return { destination, available, selected };
}

function toPricingCoupon(coupon: CouponCheck): PricingCoupon | null {
  return coupon.kind === "applied" ? { discount: coupon.discount, isFreeShipping: coupon.isFreeShipping } : null;
}

interface PricedCart {
  lines: readonly PricedLine[];
  coupon: CouponCheck;
  totals: CartTotalsDTO;
}

function toCartDTO(row: CartRow | null, { lines, coupon, totals }: PricedCart): CartDTO {
  return {
    id: row?.id ?? null,
    lines: lines.map((line) => line.dto),
    coupon: coupon.kind === "applied" ? toAppliedCouponDTO(coupon) : null,
    couponNotice: coupon.kind === "rejected" ? coupon.message : null,
    totals,
    updatedAt: row?.updatedAt.toISOString() ?? null,
  };
}

/** Price a cart row (or the empty cart when `row` is null). Reads only; never writes. */
export async function buildCartView(row: CartRow | null, options: CartViewOptions): Promise<CartView> {
  const lines = (row?.items ?? []).map(priceCartLine);
  const pricingLines = toPricingLines(lines);
  const { subtotal } = sumLines(pricingLines);
  const [coupon, methods] = await Promise.all([
    checkCoupon(row?.couponCode ?? null, { subtotal, now: options.now, email: options.email }),
    getActiveShippingMethods(),
  ]);
  const shipping = chooseShipping(methods, options.selection);
  const pricingCoupon = toPricingCoupon(coupon);
  const totals = computeCartTotals({
    lines: pricingLines,
    coupon: pricingCoupon,
    shippingMethod: shipping.selected,
    destination: shipping.destination,
    freeShippingThreshold: lowestFreeShippingThreshold(shipping.destination ? shipping.available : methods),
    currency: STORE.currency,
  });
  const priceContext: ShippingPriceContext = {
    discountedSubtotal: totals.subtotal - totals.discountTotal,
    hasFreeShippingCoupon: pricingCoupon?.isFreeShipping ?? false,
  };
  const cart = toCartDTO(row, { lines, coupon, totals });
  const quote: CartQuoteDTO = {
    cart,
    destination: shipping.destination,
    shippingMethods: shipping.available.map((method) => toShippingMethodDTO(method, priceContext, options.now)),
    selectedShippingMethodCode: shipping.selected?.code ?? null,
    totals,
  };
  return { cart, quote, lines, coupon, availableMethods: shipping.available, selectedMethod: shipping.selected };
}
