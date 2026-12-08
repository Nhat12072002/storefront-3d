/**
 * Totals of a seeded order, from the same functions the checkout prices with: computeCartTotals for the
 * arithmetic, the shipping method's own rate, and the static tax table for the destination.
 */
import { computeCartTotals } from "@/domain/pricing";
import { lowestFreeShippingThreshold, shipsTo } from "@/domain/shipping";
import type { Money } from "@/lib/money";
import type { AddressSnapshot } from "@/types/order";

import type { ShippingMethodCode } from "../../shipping";
import type { Rng } from "../../support/random";
import type { ShippingMethodRecord } from "../commerce";

import type { BasketLine } from "./basket";
import type { AppliedCoupon } from "./coupons";

export interface OrderTotals {
  subtotal: Money;
  discountTotal: Money;
  shippingTotal: Money;
  taxTotal: Money;
  grandTotal: Money;
}

/** How often shoppers pick each method where it is offered. */
const METHOD_WEIGHTS: Readonly<Record<ShippingMethodCode, number>> = { standard: 72, express: 20, "next-day": 8 };

export function methodsShippingTo(methods: readonly ShippingMethodRecord[], country: string): ShippingMethodRecord[] {
  return methods.filter((method) => shipsTo([...method.seed.countries], country));
}

export function pickShippingMethod(methods: readonly ShippingMethodRecord[], country: string, rng: Rng): ShippingMethodRecord {
  return rng.weighted(methodsShippingTo(methods, country), (method) => METHOD_WEIGHTS[method.seed.code]);
}

export function requireShippingMethod(methods: readonly ShippingMethodRecord[], code: ShippingMethodCode, country: string): ShippingMethodRecord {
  const method = methodsShippingTo(methods, country).find((candidate) => candidate.seed.code === code);
  if (!method) throw new Error(`Shipping method "${code}" does not ship to ${country}.`);
  return method;
}

export function subtotalOf(lines: readonly BasketLine[]): Money {
  return lines.reduce((sum, line) => sum + line.variant.unitPrice * line.quantity, 0);
}

export interface PricingRequest {
  lines: readonly BasketLine[];
  coupon: AppliedCoupon | null;
  method: ShippingMethodRecord;
  methods: readonly ShippingMethodRecord[];
  destination: AddressSnapshot;
}

/** Totals as the checkout computes them. Throws if shipping or tax could not be priced for the address. */
export function priceOrder(request: PricingRequest): OrderTotals {
  const totals = computeCartTotals({
    lines: request.lines.map((line) => ({ unitPrice: line.variant.unitPrice, quantity: line.quantity })),
    coupon: request.coupon,
    shippingMethod: request.method.rate,
    destination: {
      country: request.destination.country,
      region: request.destination.region ?? null,
      postalCode: request.destination.postalCode,
    },
    freeShippingThreshold: lowestFreeShippingThreshold(request.methods.map((method) => method.rate)),
  });
  if (totals.shippingTotal === null || totals.taxTotal === null) {
    throw new Error(`Cannot price an order to ${request.destination.city}, ${request.destination.country}.`);
  }
  return {
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    shippingTotal: totals.shippingTotal,
    taxTotal: totals.taxTotal,
    grandTotal: totals.grandTotal,
  };
}
