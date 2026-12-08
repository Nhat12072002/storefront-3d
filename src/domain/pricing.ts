/**
 * Cart totals. Pure functions on integer cents.
 *
 * Order of operations (documented because every rounding decision lives here):
 *   1. subtotal        = Σ unit price × quantity
 *   2. discount        = the coupon's discount, never more than the subtotal
 *   3. shipping        = the method's list price, or 0 when a FREE_SHIPPING coupon applies or the
 *                        discounted subtotal reaches the method's free-shipping threshold
 *   4. tax             = rate × (subtotal − discount), rounded half-up to the cent; shipping is untaxed
 *   5. grand total     = subtotal − discount + shipping + tax (unknown parts count as 0)
 * Percentage discounts are rounded in src/domain/coupons.ts, tax in src/domain/tax.ts. Nothing else rounds.
 */
import { STORE } from "@/config/store";
import type { Money } from "@/lib/money";
import type { CartTotalsDTO, ShippingDestination } from "@/types/cart";

import { freeShippingRemaining, resolveShippingPrice, type ShippingPriceContext, type ShippingRate } from "./shipping";
import { calculateTax, resolveTaxRate } from "./tax";

export interface PricingLine {
  unitPrice: Money;
  quantity: number;
}

/** The outcome of `evaluateCoupon` that pricing needs. */
export interface PricingCoupon {
  discount: Money;
  isFreeShipping: boolean;
}

export interface CartPricingInput {
  /** Purchasable lines only: sold-out and unavailable lines are left out by the caller. */
  lines: readonly PricingLine[];
  coupon: PricingCoupon | null;
  /** null until the shopper has picked (or been given) a shipping method. */
  shippingMethod: ShippingRate | null;
  /** null until the shopper has told us where the order goes. */
  destination: ShippingDestination | null;
  /**
   * Tax rate supplied by a TaxProvider. `undefined` falls back to the static table in
   * src/config/tax.ts; `null` means the rate cannot be estimated yet.
   */
  taxRate?: number | null;
  /** Lowest spend that unlocks free shipping, or null when no method can be free. */
  freeShippingThreshold: Money | null;
  currency?: string;
}

export function sumLines(lines: readonly PricingLine[]): { subtotal: Money; itemCount: number } {
  return lines.reduce(
    (totals, line) => ({
      subtotal: totals.subtotal + line.unitPrice * line.quantity,
      itemCount: totals.itemCount + line.quantity,
    }),
    { subtotal: 0, itemCount: 0 },
  );
}

function resolveTax(input: CartPricingInput, taxableAmount: Money): Money | null {
  if (!input.destination) return null;
  const rate = input.taxRate === undefined ? resolveTaxRate(input.destination) : input.taxRate;
  return rate === null ? null : calculateTax(taxableAmount, rate);
}

/** Totals for a cart, a coupon that already passed `evaluateCoupon`, a shipping method and a destination. */
export function computeCartTotals(input: CartPricingInput): CartTotalsDTO {
  const { subtotal, itemCount } = sumLines(input.lines);
  const discountTotal = Math.min(Math.max(0, input.coupon?.discount ?? 0), subtotal);
  const shippingContext: ShippingPriceContext = {
    discountedSubtotal: subtotal - discountTotal,
    hasFreeShippingCoupon: input.coupon?.isFreeShipping ?? false,
  };
  const isEmpty = itemCount === 0;
  const shippingTotal =
    isEmpty || !input.shippingMethod ? null : resolveShippingPrice(input.shippingMethod, shippingContext);
  const taxTotal = isEmpty ? null : resolveTax(input, shippingContext.discountedSubtotal);

  return {
    currency: input.currency ?? STORE.currency,
    itemCount,
    subtotal,
    discountTotal,
    shippingTotal,
    taxTotal,
    grandTotal: shippingContext.discountedSubtotal + (shippingTotal ?? 0) + (taxTotal ?? 0),
    freeShippingRemaining: freeShippingRemaining(input.freeShippingThreshold, shippingContext),
  };
}
