import { describe, expect, it } from "vitest";

import {
  calculateDiscount,
  evaluateCoupon,
  isPermanentRejection,
  normalizeCouponCode,
  type CouponContext,
  type CouponRejectionReason,
  type CouponRules,
} from "@/domain/coupons";

const NOW = new Date("2026-12-08T12:00:00Z");

function coupon(overrides: Partial<CouponRules> = {}): CouponRules {
  return {
    code: "TEST10",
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

function context(overrides: Partial<CouponContext> = {}): CouponContext {
  return { subtotal: 44_900, now: NOW, priorRedemptionsByEmail: 0, ...overrides };
}

// The coupons from docs/CATALOG-PLAN.md.
const WELCOME10 = coupon({ code: "WELCOME10", value: 10, perCustomerLimit: 1 });
const WINTER20 = coupon({
  code: "WINTER20",
  value: 20,
  minSubtotal: 30_000,
  maxDiscount: 20_000,
  expiresAt: new Date("2027-01-31T23:59:59Z"),
});
const FIFTYOFF = coupon({ code: "FIFTYOFF", type: "FIXED_AMOUNT", value: 5_000, minSubtotal: 40_000 });
const FREESHIP = coupon({ code: "FREESHIP", type: "FREE_SHIPPING", value: 0 });
const EXPIRED15 = coupon({ code: "EXPIRED15", value: 15, expiresAt: new Date("2026-06-30T23:59:59Z") });
const MAXEDOUT = coupon({ code: "MAXEDOUT", value: 25, usageLimit: 1, usageCount: 1 });

function expectRejection(result: ReturnType<typeof evaluateCoupon>, reason: CouponRejectionReason): string {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("Expected the coupon to be rejected");
  expect(result.reason).toBe(reason);
  return result.message;
}

describe("normalizeCouponCode", () => {
  it("trims and uppercases", () => {
    expect(normalizeCouponCode("  welcome10 ")).toBe("WELCOME10");
  });
});

describe("calculateDiscount", () => {
  it("takes a whole percentage off the subtotal", () => {
    expect(calculateDiscount({ type: "PERCENTAGE", value: 10, maxDiscount: null }, 44_900)).toBe(4_490);
    expect(calculateDiscount({ type: "PERCENTAGE", value: 20, maxDiscount: null }, 44_900)).toBe(8_980);
  });

  it("rounds a percentage half-up to the cent", () => {
    // 15% of $1.50 is 22.5 cents.
    expect(calculateDiscount({ type: "PERCENTAGE", value: 15, maxDiscount: null }, 150)).toBe(23);
    // 15% of $123.45 is 1 851.75 cents.
    expect(calculateDiscount({ type: "PERCENTAGE", value: 15, maxDiscount: null }, 12_345)).toBe(1_852);
    // 10% of $0.04 is 0.4 cents.
    expect(calculateDiscount({ type: "PERCENTAGE", value: 10, maxDiscount: null }, 4)).toBe(0);
  });

  it("caps a percentage discount at maxDiscount", () => {
    // 20% of $1 899 is $379.80, capped at $200.
    expect(calculateDiscount({ type: "PERCENTAGE", value: 20, maxDiscount: 20_000 }, 189_900)).toBe(20_000);
    // Below the cap the percentage applies untouched.
    expect(calculateDiscount({ type: "PERCENTAGE", value: 20, maxDiscount: 20_000 }, 44_900)).toBe(8_980);
    // Exactly at the cap.
    expect(calculateDiscount({ type: "PERCENTAGE", value: 20, maxDiscount: 20_000 }, 100_000)).toBe(20_000);
  });

  it("takes a fixed amount off", () => {
    expect(calculateDiscount({ type: "FIXED_AMOUNT", value: 5_000, maxDiscount: null }, 44_900)).toBe(5_000);
  });

  it("ignores maxDiscount for fixed amounts", () => {
    expect(calculateDiscount({ type: "FIXED_AMOUNT", value: 5_000, maxDiscount: 1_000 }, 44_900)).toBe(5_000);
  });

  it("never discounts more than the subtotal", () => {
    expect(calculateDiscount({ type: "FIXED_AMOUNT", value: 5_000, maxDiscount: null }, 2_900)).toBe(2_900);
    expect(calculateDiscount({ type: "PERCENTAGE", value: 150, maxDiscount: null }, 2_900)).toBe(2_900);
    expect(calculateDiscount({ type: "PERCENTAGE", value: 100, maxDiscount: null }, 2_900)).toBe(2_900);
  });

  it("never returns a negative discount", () => {
    expect(calculateDiscount({ type: "FIXED_AMOUNT", value: -500, maxDiscount: null }, 2_900)).toBe(0);
    expect(calculateDiscount({ type: "PERCENTAGE", value: -10, maxDiscount: null }, 2_900)).toBe(0);
    expect(calculateDiscount({ type: "PERCENTAGE", value: 10, maxDiscount: null }, 0)).toBe(0);
  });

  it("takes nothing off the subtotal for free shipping", () => {
    expect(calculateDiscount({ type: "FREE_SHIPPING", value: 0, maxDiscount: null }, 44_900)).toBe(0);
  });
});

describe("evaluateCoupon: accepted coupons", () => {
  it("applies WELCOME10 to a first order", () => {
    expect(evaluateCoupon(WELCOME10, context())).toEqual({ ok: true, discount: 4_490, isFreeShipping: false });
  });

  it("applies WINTER20 above its minimum and caps it", () => {
    expect(evaluateCoupon(WINTER20, context({ subtotal: 44_900 }))).toEqual({
      ok: true,
      discount: 8_980,
      isFreeShipping: false,
    });
    expect(evaluateCoupon(WINTER20, context({ subtotal: 189_900 }))).toEqual({
      ok: true,
      discount: 20_000,
      isFreeShipping: false,
    });
  });

  it("applies FIFTYOFF at exactly its minimum spend", () => {
    expect(evaluateCoupon(FIFTYOFF, context({ subtotal: 40_000 }))).toEqual({
      ok: true,
      discount: 5_000,
      isFreeShipping: false,
    });
  });

  it("marks FREESHIP as free shipping with no subtotal discount", () => {
    expect(evaluateCoupon(FREESHIP, context({ subtotal: 2_900 }))).toEqual({
      ok: true,
      discount: 0,
      isFreeShipping: true,
    });
  });

  it("accepts a coupon on its first valid instant and until just before it expires", () => {
    const windowed = coupon({ startsAt: new Date("2026-12-08T12:00:00Z"), expiresAt: new Date("2026-12-09T12:00:00Z") });
    expect(evaluateCoupon(windowed, context({ now: new Date("2026-12-08T12:00:00Z") })).ok).toBe(true);
    expect(evaluateCoupon(windowed, context({ now: new Date("2026-12-09T11:59:59.999Z") })).ok).toBe(true);
  });

  it("accepts a coupon one redemption short of its limits", () => {
    expect(evaluateCoupon(coupon({ usageLimit: 5, usageCount: 4 }), context()).ok).toBe(true);
    expect(evaluateCoupon(coupon({ perCustomerLimit: 2 }), context({ priorRedemptionsByEmail: 1 })).ok).toBe(true);
  });
});

describe("evaluateCoupon: rejections", () => {
  it("rejects an inactive coupon", () => {
    const message = expectRejection(evaluateCoupon(coupon({ isActive: false }), context()), "inactive");
    expect(message).toBe("TEST10 is no longer available.");
  });

  it("rejects a coupon that has not started and says when it does", () => {
    const upcoming = coupon({ startsAt: new Date("2027-01-12T00:00:00Z") });
    const message = expectRejection(evaluateCoupon(upcoming, context()), "not_started");
    expect(message).toBe("TEST10 can be used from January 12, 2027.");
  });

  it("rejects EXPIRED15 and states the expiry date", () => {
    const message = expectRejection(evaluateCoupon(EXPIRED15, context()), "expired");
    expect(message).toBe("EXPIRED15 expired on June 30, 2026.");
  });

  it("treats the expiry instant itself as expired", () => {
    const expiring = coupon({ expiresAt: NOW });
    expectRejection(evaluateCoupon(expiring, context()), "expired");
  });

  it("rejects MAXEDOUT because its redemptions are used up", () => {
    const message = expectRejection(evaluateCoupon(MAXEDOUT, context()), "usage_limit");
    expect(message).toBe("MAXEDOUT has reached its redemption limit.");
  });

  it("rejects WELCOME10 for a shopper who already used it", () => {
    const message = expectRejection(
      evaluateCoupon(WELCOME10, context({ priorRedemptionsByEmail: 1 })),
      "per_customer_limit",
    );
    expect(message).toBe(
      "WELCOME10 can only be used once per customer, and it has already been used with this email address.",
    );
  });

  it("words a per-customer limit above one in the plural", () => {
    const message = expectRejection(
      evaluateCoupon(coupon({ perCustomerLimit: 3 }), context({ priorRedemptionsByEmail: 3 })),
      "per_customer_limit",
    );
    expect(message).toContain("3 times per customer");
  });

  it("rejects WINTER20 below its minimum and states the minimum and the gap", () => {
    const message = expectRejection(evaluateCoupon(WINTER20, context({ subtotal: 24_900 })), "min_subtotal");
    expect(message).toBe("WINTER20 needs a minimum spend of $300. Add $51 more to use it.");
  });

  it("states a gap that is not a whole dollar amount", () => {
    const message = expectRejection(evaluateCoupon(FIFTYOFF, context({ subtotal: 39_999 })), "min_subtotal");
    expect(message).toBe("FIFTYOFF needs a minimum spend of $400. Add $0.01 more to use it.");
  });

  it("applies the minimum spend to free-shipping coupons too", () => {
    const pricey = coupon({ code: "SHIPFREE", type: "FREE_SHIPPING", minSubtotal: 10_000 });
    expectRejection(evaluateCoupon(pricey, context({ subtotal: 9_999 })), "min_subtotal");
  });
});

describe("evaluateCoupon: which reason wins", () => {
  const everythingWrong = coupon({
    isActive: false,
    startsAt: new Date("2027-01-01T00:00:00Z"),
    expiresAt: new Date("2026-01-01T00:00:00Z"),
    usageLimit: 1,
    usageCount: 1,
    perCustomerLimit: 1,
    minSubtotal: 100_000,
  });
  const badContext = context({ subtotal: 100, priorRedemptionsByEmail: 1 });

  it("reports the most permanent reason first", () => {
    expectRejection(evaluateCoupon(everythingWrong, badContext), "inactive");
    expectRejection(evaluateCoupon({ ...everythingWrong, isActive: true }, badContext), "not_started");
    expectRejection(evaluateCoupon({ ...everythingWrong, isActive: true, startsAt: null }, badContext), "expired");
    expectRejection(
      evaluateCoupon({ ...everythingWrong, isActive: true, startsAt: null, expiresAt: null }, badContext),
      "usage_limit",
    );
    expectRejection(
      evaluateCoupon(
        { ...everythingWrong, isActive: true, startsAt: null, expiresAt: null, usageLimit: null },
        badContext,
      ),
      "per_customer_limit",
    );
    expectRejection(
      evaluateCoupon(
        { ...everythingWrong, isActive: true, startsAt: null, expiresAt: null, usageLimit: null, perCustomerLimit: null },
        badContext,
      ),
      "min_subtotal",
    );
  });
});

describe("isPermanentRejection", () => {
  it("keeps a code the shopper can still qualify for", () => {
    expect(isPermanentRejection("min_subtotal")).toBe(false);
    expect(isPermanentRejection("not_started")).toBe(false);
  });

  it("drops a code that can never apply to this cart", () => {
    const permanent: CouponRejectionReason[] = ["inactive", "expired", "usage_limit", "per_customer_limit"];
    for (const reason of permanent) expect(isPermanentRejection(reason)).toBe(true);
  });
});
