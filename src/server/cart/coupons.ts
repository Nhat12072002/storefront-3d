import "server-only";

import { evaluateCoupon, isPermanentRejection, normalizeCouponCode } from "@/domain/coupons";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { Money } from "@/lib/money";
import type { AppliedCouponDTO } from "@/types/cart";

/**
 * Coupon lookups for the cart and checkout. The rules themselves live in src/domain/coupons.ts; this
 * module only gathers the facts they need (the coupon row, the shopper's earlier redemptions).
 */

/** The database client or an interactive transaction: every read below runs in both. */
export type DbClient = Prisma.TransactionClient;

export const couponSelect = {
  id: true,
  code: true,
  description: true,
  type: true,
  value: true,
  minSubtotal: true,
  maxDiscount: true,
  startsAt: true,
  expiresAt: true,
  usageLimit: true,
  usageCount: true,
  perCustomerLimit: true,
  isActive: true,
} satisfies Prisma.CouponSelect;

export type CouponRow = Prisma.CouponGetPayload<{ select: typeof couponSelect }>;

export interface CouponCheckContext {
  /** Sum of the purchasable lines, in cents. */
  subtotal: Money;
  now: Date;
  /** Email the per-customer limit is counted against; null while the shopper is unknown. */
  email: string | null;
}

export type CouponCheck =
  | { kind: "none" }
  | { kind: "applied"; coupon: CouponRow; discount: Money; isFreeShipping: boolean }
  /** `isPermanent`: the code can never apply to this cart again, so a stored code is dropped. */
  | { kind: "rejected"; code: string; message: string; isPermanent: boolean };

export type AppliedCoupon = Extract<CouponCheck, { kind: "applied" }>;

export function findCoupon(code: string, client: DbClient = db): Promise<CouponRow | null> {
  return client.coupon.findUnique({ where: { code: normalizeCouponCode(code) }, select: couponSelect });
}

/** Orders this email already placed with the coupon. Cancelling an order gives its redemption back. */
export async function countRedemptions(couponId: string, email: string | null, client: DbClient = db): Promise<number> {
  if (!email) return 0;
  return client.order.count({ where: { couponId, email, status: { not: OrderStatus.CANCELLED } } });
}

/** Evaluate a code against a cart. Never throws for an unknown or invalid code. */
export async function checkCoupon(
  code: string | null,
  context: CouponCheckContext,
  client: DbClient = db,
): Promise<CouponCheck> {
  if (!code) return { kind: "none" };
  const coupon = await findCoupon(code, client);
  if (!coupon) {
    const normalized = normalizeCouponCode(code);
    return { kind: "rejected", code: normalized, message: unknownCouponMessage(code), isPermanent: true };
  }
  const evaluation = evaluateCoupon(coupon, {
    subtotal: context.subtotal,
    now: context.now,
    priorRedemptionsByEmail: await countRedemptions(coupon.id, context.email, client),
  });
  if (!evaluation.ok) {
    const isPermanent = isPermanentRejection(evaluation.reason);
    return { kind: "rejected", code: coupon.code, message: evaluation.message, isPermanent };
  }
  return { kind: "applied", coupon, discount: evaluation.discount, isFreeShipping: evaluation.isFreeShipping };
}

export function unknownCouponMessage(code: string): string {
  return `${normalizeCouponCode(code)} is not a valid code. Check the spelling and try again.`;
}

export function toAppliedCouponDTO(applied: AppliedCoupon): AppliedCouponDTO {
  return {
    code: applied.coupon.code,
    type: applied.coupon.type,
    description: applied.coupon.description,
    discount: applied.discount,
    isFreeShipping: applied.isFreeShipping,
  };
}
