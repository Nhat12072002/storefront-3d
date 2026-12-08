/**
 * Coupon use in the generated history, judged by evaluateCoupon exactly as the checkout judges a code.
 *
 * The ledger counts redemptions the way the shop does (see src/domain/coupons.ts): an order counts
 * from the moment it is placed, and gives its redemption back when it is cancelled; a refund keeps it.
 */
import { evaluateCoupon, type CouponEvaluation } from "@/domain/coupons";
import type { Money } from "@/lib/money";

import type { CouponCode } from "../../coupons";
import type { Rng } from "../../support/random";
import { toCouponRules, type CouponRecord } from "../commerce";

interface Redemption {
  code: CouponCode;
  email: string;
  /** When a cancellation gave the redemption back; null while the order stands. */
  releasedAt: Date | null;
}

export class CouponLedger {
  private readonly redemptions: Redemption[] = [];
  private readonly ordersByEmail = new Map<string, number>();

  /** Redemptions of `code` that count at `at`, optionally for one shopper only. */
  count(code: CouponCode, at: Date, email?: string): number {
    return this.redemptions.filter(
      (redemption) =>
        redemption.code === code &&
        (email === undefined || redemption.email === email) &&
        (redemption.releasedAt === null || redemption.releasedAt > at),
    ).length;
  }

  hasOrdered(email: string): boolean {
    return (this.ordersByEmail.get(email) ?? 0) > 0;
  }

  /** Call once per order, in the order they were placed. */
  recordOrder(email: string, code: CouponCode | null, cancelledAt: Date | null): void {
    this.ordersByEmail.set(email, (this.ordersByEmail.get(email) ?? 0) + 1);
    if (code) this.redemptions.push({ code, email, releasedAt: cancelledAt });
  }
}

export interface CouponCart {
  email: string;
  subtotal: Money;
  placedAt: Date;
  /** The order will be cancelled: it cannot be the one order that used up MAXEDOUT. */
  willBeCancelled: boolean;
}

export interface AppliedCoupon {
  record: CouponRecord;
  discount: Money;
  isFreeShipping: boolean;
}

/** Share of generated orders where the shopper tries a code. */
const COUPON_ATTEMPT_CHANCE = 0.2;

/**
 * How often shoppers try each code. WELCOME10 is only tried on a first order. MAXEDOUT is not tried at
 * random: it was a single-use code sent to one returning customer (see pickSingleUseCoupon).
 */
const ATTEMPT_WEIGHTS: Readonly<Record<CouponCode, number>> = {
  WELCOME10: 6,
  WINTER20: 5,
  EXPIRED15: 5,
  FIFTYOFF: 3,
  FREESHIP: 2,
  MAXEDOUT: 0,
};

const SINGLE_USE_CODE: CouponCode = "MAXEDOUT";

function evaluate(record: CouponRecord, ledger: CouponLedger, cart: CouponCart): CouponEvaluation {
  const rules = toCouponRules(record.seed, ledger.count(record.seed.code, cart.placedAt));
  return evaluateCoupon(rules, {
    subtotal: cart.subtotal,
    now: cart.placedAt,
    priorRedemptionsByEmail: ledger.count(record.seed.code, cart.placedAt, cart.email),
  });
}

function applied(record: CouponRecord, evaluation: CouponEvaluation): AppliedCoupon | null {
  return evaluation.ok ? { record, discount: evaluation.discount, isFreeShipping: evaluation.isFreeShipping } : null;
}

/** The first returning customer to order after the single-use code was created receives it. */
function pickSingleUseCoupon(coupons: readonly CouponRecord[], ledger: CouponLedger, cart: CouponCart): AppliedCoupon | null {
  const record = coupons.find((coupon) => coupon.seed.code === SINGLE_USE_CODE);
  if (!record || cart.willBeCancelled || !ledger.hasOrdered(cart.email) || record.createdAt > cart.placedAt) return null;
  return applied(record, evaluate(record, ledger, cart));
}

/** The code a generated order used, if any. Only codes that evaluateCoupon accepts are ever applied. */
export function chooseCoupon(
  coupons: readonly CouponRecord[],
  ledger: CouponLedger,
  cart: CouponCart,
  rng: Rng,
): AppliedCoupon | null {
  const singleUse = pickSingleUseCoupon(coupons, ledger, cart);
  if (singleUse) return singleUse;
  if (!rng.chance(COUPON_ATTEMPT_CHANCE)) return null;
  const isFirstOrder = !ledger.hasOrdered(cart.email);
  const candidates = coupons
    .filter((coupon) => ATTEMPT_WEIGHTS[coupon.seed.code] > 0 && coupon.createdAt <= cart.placedAt)
    .filter((coupon) => coupon.seed.code !== "WELCOME10" || isFirstOrder)
    .map((coupon) => applied(coupon, evaluate(coupon, ledger, cart)))
    .filter((coupon): coupon is AppliedCoupon => coupon !== null);
  return candidates.length > 0 ? rng.weighted(candidates, (coupon) => ATTEMPT_WEIGHTS[coupon.record.seed.code]) : null;
}

/** A code written into a recipe. Throws when the checkout would refuse it, which would be a recipe bug. */
export function applyCouponCode(
  code: CouponCode,
  coupons: readonly CouponRecord[],
  ledger: CouponLedger,
  cart: CouponCart,
): AppliedCoupon {
  const record = coupons.find((coupon) => coupon.seed.code === code);
  if (!record) throw new Error(`Recipe uses the unknown coupon ${code}.`);
  const evaluation = evaluate(record, ledger, cart);
  if (!evaluation.ok) throw new Error(`Recipe coupon ${code} is refused on ${cart.placedAt.toISOString()}: ${evaluation.message}`);
  return { record, discount: evaluation.discount, isFreeShipping: evaluation.isFreeShipping };
}
