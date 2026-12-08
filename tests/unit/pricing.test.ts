import { describe, expect, it } from "vitest";

import { STORE } from "@/config/store";
import { evaluateCoupon, type CouponRules } from "@/domain/coupons";
import { computeCartTotals, sumLines, type CartPricingInput, type PricingLine } from "@/domain/pricing";
import type { ShippingRate } from "@/domain/shipping";

const STANDARD: ShippingRate = { price: 800, freeOver: 15_000 };
const EXPRESS: ShippingRate = { price: 1_800, freeOver: null };
const THRESHOLD = 15_000;
const NOW = new Date("2026-12-08T12:00:00Z");

const SOTTO_ONE: PricingLine = { unitPrice: 44_900, quantity: 1 };
const DESK_HOOK: PricingLine = { unitPrice: 2_900, quantity: 1 };

function input(overrides: Partial<CartPricingInput> = {}): CartPricingInput {
  return {
    lines: [SOTTO_ONE],
    coupon: null,
    shippingMethod: null,
    destination: null,
    freeShippingThreshold: THRESHOLD,
    ...overrides,
  };
}

function couponRules(overrides: Partial<CouponRules>): CouponRules {
  return {
    code: "TEST",
    type: "PERCENTAGE",
    value: 10,
    minSubtotal: 0,
    maxDiscount: null,
    startsAt: null,
    expiresAt: null,
    usageLimit: null,
    usageCount: 0,
    perCustomerLimit: null,
    isActive: true,
    ...overrides,
  };
}

/** Evaluate a coupon against the lines the way the cart service does, and fail loudly if it is rejected. */
function applied(rules: CouponRules, lines: readonly PricingLine[]): { discount: number; isFreeShipping: boolean } {
  const evaluation = evaluateCoupon(rules, {
    subtotal: sumLines(lines).subtotal,
    now: NOW,
    priorRedemptionsByEmail: 0,
  });
  if (!evaluation.ok) throw new Error(`Coupon rejected: ${evaluation.reason}`);
  return { discount: evaluation.discount, isFreeShipping: evaluation.isFreeShipping };
}

describe("sumLines", () => {
  it("multiplies unit prices by quantities and counts units", () => {
    expect(
      sumLines([
        { unitPrice: 44_900, quantity: 2 },
        { unitPrice: 2_900, quantity: 3 },
      ]),
    ).toEqual({ subtotal: 98_500, itemCount: 5 });
  });

  it("is zero for an empty cart", () => {
    expect(sumLines([])).toEqual({ subtotal: 0, itemCount: 0 });
  });
});

describe("computeCartTotals: cart without a destination", () => {
  it("leaves shipping and tax unknown and counts them as zero", () => {
    expect(computeCartTotals(input())).toEqual({
      currency: STORE.currency,
      itemCount: 1,
      subtotal: 44_900,
      discountTotal: 0,
      shippingTotal: null,
      taxTotal: null,
      grandTotal: 44_900,
      freeShippingRemaining: 0,
    });
  });

  it("returns zeros for an empty cart and the full distance to free shipping", () => {
    expect(computeCartTotals(input({ lines: [], shippingMethod: STANDARD, destination: { country: "DK" } }))).toEqual({
      currency: STORE.currency,
      itemCount: 0,
      subtotal: 0,
      discountTotal: 0,
      shippingTotal: null,
      taxTotal: null,
      grandTotal: 0,
      freeShippingRemaining: 15_000,
    });
  });

  it("uses the store currency unless told otherwise", () => {
    expect(computeCartTotals(input()).currency).toBe("USD");
    expect(computeCartTotals(input({ currency: "EUR" })).currency).toBe("EUR");
  });
});

describe("computeCartTotals: discounts", () => {
  it("subtracts a percentage discount", () => {
    const coupon = applied(couponRules({ value: 10 }), [SOTTO_ONE]);
    const totals = computeCartTotals(input({ coupon }));
    expect(totals.discountTotal).toBe(4_490);
    expect(totals.grandTotal).toBe(40_410);
  });

  it("never lets the discount exceed the subtotal", () => {
    const totals = computeCartTotals(input({ lines: [DESK_HOOK], coupon: { discount: 5_000, isFreeShipping: false } }));
    expect(totals.discountTotal).toBe(2_900);
    expect(totals.grandTotal).toBe(0);
  });

  it("ignores a negative discount", () => {
    const totals = computeCartTotals(input({ coupon: { discount: -700, isFreeShipping: false } }));
    expect(totals.discountTotal).toBe(0);
    expect(totals.grandTotal).toBe(44_900);
  });

  it("caps a percentage coupon at its maximum discount", () => {
    const lines = [{ unitPrice: 189_900, quantity: 1 }];
    const coupon = applied(couponRules({ value: 20, maxDiscount: 20_000, minSubtotal: 30_000 }), lines);
    const totals = computeCartTotals(input({ lines, coupon }));
    expect(totals.discountTotal).toBe(20_000);
    expect(totals.grandTotal).toBe(169_900);
  });
});

describe("computeCartTotals: shipping", () => {
  const denmark = { country: "DK" };

  it("charges the list price below the threshold", () => {
    const totals = computeCartTotals(input({ lines: [DESK_HOOK], shippingMethod: STANDARD, destination: denmark }));
    expect(totals.shippingTotal).toBe(800);
    expect(totals.freeShippingRemaining).toBe(12_100);
  });

  it("is free at exactly the threshold", () => {
    const lines = [{ unitPrice: 15_000, quantity: 1 }];
    const totals = computeCartTotals(input({ lines, shippingMethod: STANDARD, destination: denmark }));
    expect(totals.shippingTotal).toBe(0);
    expect(totals.freeShippingRemaining).toBe(0);
  });

  it("compares the threshold with the discounted subtotal, not the subtotal", () => {
    const lines = [{ unitPrice: 16_000, quantity: 1 }];
    const justBelow = computeCartTotals(
      input({ lines, shippingMethod: STANDARD, destination: denmark, coupon: { discount: 1_001, isFreeShipping: false } }),
    );
    expect(justBelow.shippingTotal).toBe(800);
    expect(justBelow.freeShippingRemaining).toBe(1);

    const exactly = computeCartTotals(
      input({ lines, shippingMethod: STANDARD, destination: denmark, coupon: { discount: 1_000, isFreeShipping: false } }),
    );
    expect(exactly.shippingTotal).toBe(0);
    expect(exactly.freeShippingRemaining).toBe(0);
  });

  it("keeps express paid however large the order", () => {
    const totals = computeCartTotals(input({ shippingMethod: EXPRESS, destination: denmark }));
    expect(totals.shippingTotal).toBe(1_800);
  });

  it("zeroes shipping for a free-shipping coupon, also on express and below the threshold", () => {
    const coupon = applied(couponRules({ type: "FREE_SHIPPING", value: 0 }), [DESK_HOOK]);
    const totals = computeCartTotals(
      input({ lines: [DESK_HOOK], shippingMethod: EXPRESS, destination: denmark, coupon }),
    );
    expect(totals.shippingTotal).toBe(0);
    expect(totals.discountTotal).toBe(0);
    expect(totals.freeShippingRemaining).toBe(0);
  });

  it("has no shipping total until a method is known", () => {
    expect(computeCartTotals(input({ destination: denmark })).shippingTotal).toBeNull();
  });

  it("reports no free-shipping progress when no method can be free", () => {
    const totals = computeCartTotals(input({ shippingMethod: EXPRESS, destination: denmark, freeShippingThreshold: null }));
    expect(totals.freeShippingRemaining).toBeNull();
  });
});

describe("computeCartTotals: tax", () => {
  it("taxes the discounted subtotal and leaves shipping untaxed", () => {
    const coupon = applied(couponRules({ value: 10 }), [SOTTO_ONE]);
    const totals = computeCartTotals(
      input({ coupon, shippingMethod: EXPRESS, destination: { country: "US", region: "CA" } }),
    );
    // (44 900 − 4 490) × 7.25% = 2 929.725 → 2 930; the $18 shipping adds no tax.
    expect(totals).toMatchObject({
      subtotal: 44_900,
      discountTotal: 4_490,
      shippingTotal: 1_800,
      taxTotal: 2_930,
      grandTotal: 45_140,
    });
  });

  it("applies national VAT", () => {
    const totals = computeCartTotals(input({ shippingMethod: STANDARD, destination: { country: "DK" } }));
    expect(totals.taxTotal).toBe(11_225);
    expect(totals.grandTotal).toBe(56_125);
  });

  it("rounds tax half-up to the cent", () => {
    const lines = [{ unitPrice: 200, quantity: 1 }];
    const totals = computeCartTotals(input({ lines, destination: { country: "US", region: "CA" } }));
    expect(totals.taxTotal).toBe(15);
  });

  it("charges no tax where the rate is zero", () => {
    const totals = computeCartTotals(input({ destination: { country: "US", region: "OR" } }));
    expect(totals.taxTotal).toBe(0);
  });

  it("leaves tax unknown until the state is known", () => {
    const totals = computeCartTotals(input({ shippingMethod: STANDARD, destination: { country: "US" } }));
    expect(totals.taxTotal).toBeNull();
    expect(totals.grandTotal).toBe(44_900);
  });

  it("uses a rate supplied by a tax provider instead of the table", () => {
    const totals = computeCartTotals(input({ destination: { country: "DK" }, taxRate: 0.1 }));
    expect(totals.taxTotal).toBe(4_490);
  });

  it("treats a provider that cannot estimate as unknown tax", () => {
    const totals = computeCartTotals(input({ destination: { country: "DK" }, taxRate: null }));
    expect(totals.taxTotal).toBeNull();
  });

  it("taxes nothing when a coupon covers the whole subtotal", () => {
    const totals = computeCartTotals(
      input({
        lines: [DESK_HOOK],
        coupon: { discount: 2_900, isFreeShipping: false },
        shippingMethod: STANDARD,
        destination: { country: "DK" },
      }),
    );
    expect(totals.taxTotal).toBe(0);
    expect(totals.grandTotal).toBe(800);
  });
});

describe("computeCartTotals: combinations", () => {
  it("combines a capped percentage coupon, free standard shipping and VAT", () => {
    const lines = [
      { unitPrice: 189_900, quantity: 1 },
      { unitPrice: 8_900, quantity: 2 },
    ];
    const coupon = applied(couponRules({ value: 20, maxDiscount: 20_000, minSubtotal: 30_000 }), lines);
    const totals = computeCartTotals(input({ lines, coupon, shippingMethod: STANDARD, destination: { country: "DE" } }));
    // subtotal 207 700; 20% = 41 540 capped at 20 000; taxable 187 700 × 19% = 35 663.
    expect(totals).toEqual({
      currency: "USD",
      itemCount: 3,
      subtotal: 207_700,
      discountTotal: 20_000,
      shippingTotal: 0,
      taxTotal: 35_663,
      grandTotal: 223_363,
      freeShippingRemaining: 0,
    });
  });

  it("charges shipping when a fixed discount drops the cart below the threshold", () => {
    const lines = [{ unitPrice: 17_900, quantity: 1 }];
    const coupon = applied(couponRules({ type: "FIXED_AMOUNT", value: 5_000 }), lines);
    const totals = computeCartTotals(
      input({ lines, coupon, shippingMethod: STANDARD, destination: { country: "US", region: "NY" } }),
    );
    // 17 900 − 5 000 = 12 900 < 15 000 → $8 shipping; tax 12 900 × 4% = 516.
    expect(totals).toMatchObject({
      discountTotal: 5_000,
      shippingTotal: 800,
      taxTotal: 516,
      grandTotal: 14_216,
      freeShippingRemaining: 2_100,
    });
  });

  it("always satisfies grand total = subtotal − discount + shipping + tax, in whole cents", () => {
    for (let unitPrice = 99; unitPrice < 60_000; unitPrice += 3_701) {
      for (const quantity of [1, 2, 7]) {
        for (const discount of [0, 1, 4_999, 1_000_000]) {
          const totals = computeCartTotals(
            input({
              lines: [{ unitPrice, quantity }],
              coupon: { discount, isFreeShipping: false },
              shippingMethod: STANDARD,
              destination: { country: "CA", region: "QC" },
            }),
          );
          const { subtotal, discountTotal, shippingTotal, taxTotal, grandTotal } = totals;
          expect(grandTotal).toBe(subtotal - discountTotal + (shippingTotal ?? 0) + (taxTotal ?? 0));
          expect(discountTotal).toBeLessThanOrEqual(subtotal);
          expect(grandTotal).toBeGreaterThanOrEqual(0);
          for (const amount of [subtotal, discountTotal, shippingTotal, taxTotal, grandTotal]) {
            expect(Number.isInteger(amount)).toBe(true);
          }
        }
      }
    }
  });
});
