/**
 * Coupon rules. Pure functions: the clock and the shopper's redemption history are passed in.
 *
 * Rounding rule: a percentage discount is rounded half-up to the nearest cent using integer
 * arithmetic, then capped by `maxDiscount`, and no discount ever exceeds the subtotal.
 *
 * Validity window: a coupon is valid from `startsAt` (inclusive) until `expiresAt` (exclusive).
 * Redemptions: an order counts against the limits from the moment it is placed; cancelling the
 * order gives the redemption back (see src/server/orders), refunding it does not.
 */
import { STORE } from "@/config/store";
import type { DiscountType } from "@/generated/prisma/enums";
import { formatMoney, type Money } from "@/lib/money";

/** The rule fields of a Coupon row. */
export interface CouponRules {
  code: string;
  type: DiscountType;
  /** Whole percent for PERCENTAGE, cents for FIXED_AMOUNT, ignored for FREE_SHIPPING. */
  value: number;
  minSubtotal: Money;
  maxDiscount: Money | null;
  startsAt: Date | null;
  expiresAt: Date | null;
  usageLimit: number | null;
  usageCount: number;
  perCustomerLimit: number | null;
  isActive: boolean;
}

export interface CouponContext {
  /** Sum of the purchasable cart lines, in cents. */
  subtotal: Money;
  now: Date;
  /** Orders this shopper has already placed with the coupon. Pass 0 while the shopper is unknown. */
  priorRedemptionsByEmail: number;
}

export type CouponRejectionReason =
  | "inactive"
  | "not_started"
  | "expired"
  | "usage_limit"
  | "per_customer_limit"
  | "min_subtotal";

export type CouponEvaluation =
  | { ok: true; discount: Money; isFreeShipping: boolean }
  | { ok: false; reason: CouponRejectionReason; message: string };

const PERCENT_BASE = 100;
const dateFormatter = new Intl.DateTimeFormat(STORE.locale, {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** Codes are stored uppercase without surrounding whitespace. */
export function normalizeCouponCode(input: string): string {
  return input.trim().toUpperCase();
}

/** Amount a coupon takes off a subtotal, before any eligibility check. Always within [0, subtotal]. */
export function calculateDiscount(coupon: Pick<CouponRules, "type" | "value" | "maxDiscount">, subtotal: Money): Money {
  if (subtotal <= 0) return 0;
  if (coupon.type === "FREE_SHIPPING") return 0;
  if (coupon.type === "FIXED_AMOUNT") return clampDiscount(coupon.value, subtotal);
  const percent = Math.max(0, coupon.value);
  const rounded = Math.floor((subtotal * percent + PERCENT_BASE / 2) / PERCENT_BASE);
  const capped = coupon.maxDiscount === null ? rounded : Math.min(rounded, coupon.maxDiscount);
  return clampDiscount(capped, subtotal);
}

function clampDiscount(discount: Money, subtotal: Money): Money {
  return Math.min(Math.max(0, discount), subtotal);
}

function reject(reason: CouponRejectionReason, message: string): CouponEvaluation {
  return { ok: false, reason, message };
}

function perCustomerMessage(code: string, limit: number): string {
  return limit === 1
    ? `${code} can only be used once per customer, and it has already been used with this email address.`
    : `${code} can only be used ${limit} times per customer, and that limit has been reached for this email address.`;
}

/**
 * Decide whether a coupon applies to a cart. Checks run from the most permanent reason to the one
 * the shopper can fix (the minimum spend), so the message names the real obstacle.
 */
export function evaluateCoupon(coupon: CouponRules, context: CouponContext): CouponEvaluation {
  const { code } = coupon;
  if (!coupon.isActive) return reject("inactive", `${code} is no longer available.`);
  if (coupon.startsAt && context.now < coupon.startsAt) {
    return reject("not_started", `${code} can be used from ${dateFormatter.format(coupon.startsAt)}.`);
  }
  if (coupon.expiresAt && context.now >= coupon.expiresAt) {
    return reject("expired", `${code} expired on ${dateFormatter.format(coupon.expiresAt)}.`);
  }
  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
    return reject("usage_limit", `${code} has reached its redemption limit.`);
  }
  if (coupon.perCustomerLimit !== null && context.priorRedemptionsByEmail >= coupon.perCustomerLimit) {
    return reject("per_customer_limit", perCustomerMessage(code, coupon.perCustomerLimit));
  }
  if (context.subtotal < coupon.minSubtotal) {
    const missing = formatMoney(coupon.minSubtotal - context.subtotal);
    return reject(
      "min_subtotal",
      `${code} needs a minimum spend of ${formatMoney(coupon.minSubtotal)}. Add ${missing} more to use it.`,
    );
  }
  return {
    ok: true,
    discount: calculateDiscount(coupon, context.subtotal),
    isFreeShipping: coupon.type === "FREE_SHIPPING",
  };
}

/**
 * Reasons that can never become valid again for this cart. Services clear a stored code that is
 * rejected for one of these; a code below its minimum spend stays so it applies again once the
 * cart qualifies.
 */
export function isPermanentRejection(reason: CouponRejectionReason): boolean {
  return reason !== "min_subtotal" && reason !== "not_started";
}
