/**
 * Shipping rules. Pure functions: the clock is always passed in.
 */
import { STORE } from "@/config/store";
import type { Money } from "@/lib/money";

/** Entry in ShippingMethod.countries that means "ships everywhere". */
export const ALL_COUNTRIES = "*";

/** The pricing facts of one shipping method. */
export interface ShippingRate {
  /** List price in cents. */
  price: Money;
  /** Free when the discounted subtotal reaches this amount; null when the method is never free. */
  freeOver: Money | null;
}

export interface ShippingPriceContext {
  /** Subtotal after discounts, in cents. */
  discountedSubtotal: Money;
  hasFreeShippingCoupon: boolean;
}

/** True when a method with this country list delivers to `country` (ISO 3166-1 alpha-2). */
export function shipsTo(countries: readonly string[], country: string): boolean {
  const wanted = country.trim().toUpperCase();
  if (!wanted) return false;
  return countries.some((entry) => entry === ALL_COUNTRIES || entry.toUpperCase() === wanted);
}

/** True when the method costs nothing for this cart. */
export function isShippingFree(rate: ShippingRate, context: ShippingPriceContext): boolean {
  if (context.hasFreeShippingCoupon || rate.price <= 0) return true;
  return rate.freeOver !== null && context.discountedSubtotal >= rate.freeOver;
}

/** Price of a method for this cart, after the free-shipping threshold and coupons. */
export function resolveShippingPrice(rate: ShippingRate, context: ShippingPriceContext): Money {
  return isShippingFree(rate, context) ? 0 : rate.price;
}

/** The lowest free-shipping threshold among the given methods, or null when none of them can be free. */
export function lowestFreeShippingThreshold(rates: readonly ShippingRate[]): Money | null {
  const thresholds = rates.map((rate) => rate.freeOver).filter((value): value is Money => value !== null);
  return thresholds.length > 0 ? Math.min(...thresholds) : null;
}

/**
 * Spend still needed to unlock free shipping: 0 once unlocked, null when no method can be free.
 * The comparison uses the discounted subtotal, like the shipping price itself.
 */
export function freeShippingRemaining(threshold: Money | null, context: ShippingPriceContext): Money | null {
  if (threshold === null) return null;
  if (context.hasFreeShippingCoupon) return 0;
  return Math.max(0, threshold - context.discountedSubtotal);
}

const MILLISECONDS_PER_DAY = 86_400_000;
const monthFormatter = new Intl.DateTimeFormat(STORE.locale, { month: "short", timeZone: "UTC" });

function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * MILLISECONDS_PER_DAY);
}

function dayAndMonth(date: Date): { day: number; month: string } {
  return { day: date.getUTCDate(), month: monthFormatter.format(date) };
}

/**
 * Delivery window as calendar days in UTC: "12–15 Dec", "30 Dec – 2 Jan", or "9 Dec" for a single day.
 * `minDays`/`maxDays` are counted from `from`.
 */
export function formatDeliveryWindow(from: Date, minDays: number, maxDays: number): string {
  const earliest = dayAndMonth(addDays(from, Math.min(minDays, maxDays)));
  const latest = dayAndMonth(addDays(from, Math.max(minDays, maxDays)));
  if (earliest.day === latest.day && earliest.month === latest.month) return `${latest.day} ${latest.month}`;
  if (earliest.month === latest.month) return `${earliest.day}–${latest.day} ${latest.month}`;
  return `${earliest.day} ${earliest.month} – ${latest.day} ${latest.month}`;
}

/** Label for a shipping option in the cart and at checkout, e.g. "Arrives 12–15 Dec". */
export function formatArrivalLabel(from: Date, minDays: number, maxDays: number): string {
  return `Arrives ${formatDeliveryWindow(from, minDays, maxDays)}`;
}

/** Label for an order that is on its way, e.g. "Estimated delivery 12–15 Dec". */
export function formatEstimatedDeliveryLabel(from: Date, minDays: number, maxDays: number): string {
  return `Estimated delivery ${formatDeliveryWindow(from, minDays, maxDays)}`;
}
