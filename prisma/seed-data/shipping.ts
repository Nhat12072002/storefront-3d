/**
 * Shipping methods from docs/CATALOG-PLAN.md. Codes, prices, delivery windows and countries are binding.
 * The free-shipping threshold of the standard method is read from POLICIES so the two cannot drift.
 */
import { POLICIES, type ShippingCountryCode } from "@/config/store";

/** Marker stored in ShippingMethod.countries for a method that ships to every country we serve. */
export const ALL_COUNTRIES = "*";

export type ShippingMethodCode = "standard" | "express" | "next-day";

export type SeedShippingMethod = {
  code: ShippingMethodCode;
  name: string;
  description: string;
  priceCents: number;
  /** Free when the discounted subtotal reaches this amount; null when the method is never free. */
  freeOverCents: number | null;
  minDays: number;
  maxDays: number;
  countries: readonly [typeof ALL_COUNTRIES] | readonly ShippingCountryCode[];
};

export const SHIPPING_METHODS: readonly SeedShippingMethod[] = [
  {
    code: "standard",
    name: "Standard",
    description: "Tracked delivery in 3 to 6 days.",
    priceCents: 800,
    freeOverCents: POLICIES.freeShippingThresholdCents,
    minDays: 3,
    maxDays: 6,
    countries: [ALL_COUNTRIES],
  },
  {
    code: "express",
    name: "Express",
    description: "Tracked delivery in 1 to 3 days.",
    priceCents: 1_800,
    freeOverCents: null,
    minDays: 1,
    maxDays: 3,
    countries: [ALL_COUNTRIES],
  },
  {
    code: "next-day",
    name: "Next day",
    description: "Tracked delivery on the next day.",
    priceCents: 3_200,
    freeOverCents: null,
    minDays: 1,
    maxDays: 1,
    countries: ["US", "DK", "DE", "NL", "SE", "GB"],
  },
];

export function shipsTo(method: SeedShippingMethod, countryCode: string): boolean {
  return method.countries.some((country) => country === ALL_COUNTRIES || country === countryCode);
}
