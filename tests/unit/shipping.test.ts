import { describe, expect, it } from "vitest";

import {
  ALL_COUNTRIES,
  formatArrivalLabel,
  formatDeliveryWindow,
  formatEstimatedDeliveryLabel,
  freeShippingRemaining,
  isShippingFree,
  lowestFreeShippingThreshold,
  resolveShippingPrice,
  shipsTo,
  type ShippingRate,
} from "@/domain/shipping";

// The three methods from docs/CATALOG-PLAN.md.
const STANDARD: ShippingRate = { price: 800, freeOver: 15_000 };
const EXPRESS: ShippingRate = { price: 1_800, freeOver: null };
const NEXT_DAY: ShippingRate = { price: 3_200, freeOver: null };
const NEXT_DAY_COUNTRIES = ["US", "DK", "DE", "NL", "SE", "GB"];

describe("shipsTo", () => {
  it("accepts every country for the wildcard", () => {
    expect(shipsTo([ALL_COUNTRIES], "JP")).toBe(true);
    expect(shipsTo(["*"], "VN")).toBe(true);
  });

  it("accepts only listed countries otherwise", () => {
    expect(shipsTo(NEXT_DAY_COUNTRIES, "DK")).toBe(true);
    expect(shipsTo(NEXT_DAY_COUNTRIES, "JP")).toBe(false);
  });

  it("ignores case and surrounding whitespace", () => {
    expect(shipsTo(NEXT_DAY_COUNTRIES, " dk ")).toBe(true);
    expect(shipsTo(["dk"], "DK")).toBe(true);
  });

  it("rejects an empty country or an empty list", () => {
    expect(shipsTo(["*"], "")).toBe(false);
    expect(shipsTo([], "US")).toBe(false);
  });
});

describe("resolveShippingPrice", () => {
  it("charges the list price below the threshold", () => {
    expect(resolveShippingPrice(STANDARD, { discountedSubtotal: 14_999, hasFreeShippingCoupon: false })).toBe(800);
  });

  it("is free at exactly the threshold and above it", () => {
    expect(resolveShippingPrice(STANDARD, { discountedSubtotal: 15_000, hasFreeShippingCoupon: false })).toBe(0);
    expect(resolveShippingPrice(STANDARD, { discountedSubtotal: 44_900, hasFreeShippingCoupon: false })).toBe(0);
  });

  it("never makes a method without a threshold free by spend alone", () => {
    expect(resolveShippingPrice(EXPRESS, { discountedSubtotal: 500_000, hasFreeShippingCoupon: false })).toBe(1_800);
    expect(resolveShippingPrice(NEXT_DAY, { discountedSubtotal: 500_000, hasFreeShippingCoupon: false })).toBe(3_200);
  });

  it("is free for every method with a free-shipping coupon", () => {
    const context = { discountedSubtotal: 2_900, hasFreeShippingCoupon: true };
    expect(resolveShippingPrice(STANDARD, context)).toBe(0);
    expect(resolveShippingPrice(EXPRESS, context)).toBe(0);
    expect(resolveShippingPrice(NEXT_DAY, context)).toBe(0);
  });

  it("reports whether a method is free", () => {
    expect(isShippingFree(STANDARD, { discountedSubtotal: 100, hasFreeShippingCoupon: false })).toBe(false);
    expect(isShippingFree(STANDARD, { discountedSubtotal: 15_000, hasFreeShippingCoupon: false })).toBe(true);
    expect(isShippingFree({ price: 0, freeOver: null }, { discountedSubtotal: 0, hasFreeShippingCoupon: false })).toBe(
      true,
    );
  });
});

describe("free-shipping progress", () => {
  it("finds the lowest threshold among the methods", () => {
    expect(lowestFreeShippingThreshold([EXPRESS, STANDARD, { price: 500, freeOver: 20_000 }])).toBe(15_000);
  });

  it("has no threshold when no method can be free", () => {
    expect(lowestFreeShippingThreshold([EXPRESS, NEXT_DAY])).toBeNull();
    expect(lowestFreeShippingThreshold([])).toBeNull();
  });

  it("returns the spend still needed", () => {
    expect(freeShippingRemaining(15_000, { discountedSubtotal: 12_900, hasFreeShippingCoupon: false })).toBe(2_100);
    expect(freeShippingRemaining(15_000, { discountedSubtotal: 0, hasFreeShippingCoupon: false })).toBe(15_000);
  });

  it("returns zero once unlocked, by spend or by coupon", () => {
    expect(freeShippingRemaining(15_000, { discountedSubtotal: 15_000, hasFreeShippingCoupon: false })).toBe(0);
    expect(freeShippingRemaining(15_000, { discountedSubtotal: 90_000, hasFreeShippingCoupon: false })).toBe(0);
    expect(freeShippingRemaining(15_000, { discountedSubtotal: 2_900, hasFreeShippingCoupon: true })).toBe(0);
  });

  it("returns null when there is no free-shipping rule", () => {
    expect(freeShippingRemaining(null, { discountedSubtotal: 2_900, hasFreeShippingCoupon: false })).toBeNull();
    expect(freeShippingRemaining(null, { discountedSubtotal: 2_900, hasFreeShippingCoupon: true })).toBeNull();
  });
});

describe("delivery window labels", () => {
  const eighthOfDecember = new Date("2026-12-08T10:30:00Z");

  it("formats a window inside one month", () => {
    expect(formatDeliveryWindow(eighthOfDecember, 3, 6)).toBe("11–14 Dec");
  });

  it("formats a single day", () => {
    expect(formatDeliveryWindow(eighthOfDecember, 1, 1)).toBe("9 Dec");
  });

  it("formats a window that crosses a month and a year", () => {
    expect(formatDeliveryWindow(new Date("2026-12-29T10:00:00Z"), 1, 4)).toBe("30 Dec – 2 Jan");
    expect(formatDeliveryWindow(new Date("2027-01-30T10:00:00Z"), 1, 3)).toBe("31 Jan – 2 Feb");
  });

  it("uses UTC calendar days regardless of the time of day", () => {
    expect(formatDeliveryWindow(new Date("2026-12-08T23:59:59Z"), 1, 3)).toBe("9–11 Dec");
    expect(formatDeliveryWindow(new Date("2026-12-08T00:00:00Z"), 1, 3)).toBe("9–11 Dec");
  });

  it("tolerates swapped bounds", () => {
    expect(formatDeliveryWindow(eighthOfDecember, 6, 3)).toBe("11–14 Dec");
  });

  it("prefixes the window for the cart and for tracking", () => {
    expect(formatArrivalLabel(eighthOfDecember, 3, 6)).toBe("Arrives 11–14 Dec");
    expect(formatEstimatedDeliveryLabel(eighthOfDecember, 1, 3)).toBe("Estimated delivery 9–11 Dec");
  });
});
