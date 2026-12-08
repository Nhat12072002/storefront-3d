/**
 * Tax arithmetic. Pure functions.
 *
 * Rounding rule: tax is rounded half-up to the nearest cent. Rates are fractions such as 0.0725, which
 * binary floating point cannot represent exactly, so the rate is first scaled to an integer number
 * of millionths and the multiplication is done on integers. `0.0725 × $2.00` is therefore 15 cents,
 * not the 14 that `Math.round(200 * 0.0725)` produces.
 */
import { TAX_RULES, getTaxRate } from "@/config/tax";
import type { Money } from "@/lib/money";
import type { ShippingDestination } from "@/types/cart";

const RATE_SCALE = 1_000_000;

/**
 * Rate for a destination from the static table in src/config/tax.ts.
 * Returns null when the rate depends on a state or province that is missing or unknown, so the
 * cart can show "calculated at checkout" instead of a wrong estimate. Unknown countries are untaxed.
 */
export function resolveTaxRate(destination: ShippingDestination): number | null {
  const country = destination.country.trim().toUpperCase();
  const rule = TAX_RULES[country];
  if (!rule) return 0;
  if (!rule.regions) return rule.rate;
  const region = destination.region?.trim().toUpperCase();
  if (!region || !(region in rule.regions)) return null;
  return getTaxRate(country, region);
}

/** Tax on a taxable amount in cents, rounded half-up to the cent. Never negative. */
export function calculateTax(taxableAmount: Money, rate: number): Money {
  if (taxableAmount <= 0 || rate <= 0) return 0;
  const scaledRate = Math.round(rate * RATE_SCALE);
  return Math.floor((taxableAmount * scaledRate + RATE_SCALE / 2) / RATE_SCALE);
}
