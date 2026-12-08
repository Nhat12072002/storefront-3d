/**
 * ShippingMethod and Coupon rows, and the rule objects the order generator prices with. The rules are
 * the domain's own shapes (ShippingRate, CouponRules), so seeded orders are priced exactly as checkout
 * would price them.
 */
import type { CouponRules } from "@/domain/coupons";
import type { ShippingRate } from "@/domain/shipping";
import type { Prisma } from "@/generated/prisma/client";

import { COUPONS, type CouponCode, type SeedCoupon } from "../coupons";
import { SHIPPING_METHODS, type SeedShippingMethod } from "../shipping";
import { daysBefore } from "../support/clock";
import { seedId } from "../support/ids";

import { STORE_OPENED_DAYS_AGO } from "./taxonomy";

export interface ShippingMethodRecord {
  id: string;
  seed: SeedShippingMethod;
  rate: ShippingRate;
}

export interface CouponRecord {
  id: string;
  seed: SeedCoupon;
  createdAt: Date;
}

export function buildShippingMethodRecords(): ShippingMethodRecord[] {
  return SHIPPING_METHODS.map((method) => ({
    id: seedId("shipping-method", method.code),
    seed: method,
    rate: { price: method.priceCents, freeOver: method.freeOverCents },
  }));
}

export function buildShippingMethodRows(
  methods: readonly ShippingMethodRecord[],
  now: Date,
): Prisma.ShippingMethodCreateManyInput[] {
  const openedAt = daysBefore(now, STORE_OPENED_DAYS_AGO);
  return methods.map(({ id, seed }, position) => ({
    id,
    code: seed.code,
    name: seed.name,
    description: seed.description,
    price: seed.priceCents,
    freeOver: seed.freeOverCents,
    minDays: seed.minDays,
    maxDays: seed.maxDays,
    countries: [...seed.countries],
    isActive: true,
    position,
    createdAt: openedAt,
    updatedAt: openedAt,
  }));
}

export function buildCouponRecords(now: Date): CouponRecord[] {
  return COUPONS.map((coupon) => ({
    id: seedId("coupon", coupon.code),
    seed: coupon,
    createdAt: daysBefore(now, coupon.createdDaysAgo),
  }));
}

/** The coupon as evaluateCoupon sees it, with the redemptions counted so far. */
export function toCouponRules(coupon: SeedCoupon, usageCount: number): CouponRules {
  return {
    code: coupon.code,
    type: coupon.type,
    value: coupon.value,
    minSubtotal: coupon.minSubtotalCents,
    maxDiscount: coupon.maxDiscountCents,
    startsAt: coupon.startsAt,
    expiresAt: coupon.expiresAt,
    usageLimit: coupon.usageLimit,
    usageCount,
    perCustomerLimit: coupon.perCustomerLimit,
    isActive: true,
  };
}

/** @param usageByCode redemptions per code counted from the generated orders */
export function buildCouponRows(
  coupons: readonly CouponRecord[],
  usageByCode: ReadonlyMap<CouponCode, number>,
): Prisma.CouponCreateManyInput[] {
  return coupons.map(({ id, seed, createdAt }) => ({
    id,
    code: seed.code,
    description: seed.description,
    type: seed.type,
    value: seed.value,
    minSubtotal: seed.minSubtotalCents,
    maxDiscount: seed.maxDiscountCents,
    startsAt: seed.startsAt,
    expiresAt: seed.expiresAt,
    usageLimit: seed.usageLimit,
    usageCount: usageByCode.get(seed.code) ?? 0,
    perCustomerLimit: seed.perCustomerLimit,
    isActive: true,
    createdAt,
    updatedAt: createdAt,
  }));
}
