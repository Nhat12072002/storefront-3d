/**
 * Coupons from docs/CATALOG-PLAN.md. Codes, types, values and rules are binding.
 *
 * Usage counts are not authored here: the order generator counts the seeded orders that used each
 * code and writes that number. MAXEDOUT must end at exactly its limit (the exhausted path) and
 * EXPIRED15 ended before the seeded history begins (the expired path), so no seeded order uses it.
 */
import type { DiscountType } from "@/generated/prisma/enums";

export type CouponCode = "WELCOME10" | "WINTER20" | "FIFTYOFF" | "FREESHIP" | "EXPIRED15" | "MAXEDOUT";

export type SeedCoupon = {
  code: CouponCode;
  description: string;
  type: DiscountType;
  /** Whole percent for PERCENTAGE, cents for FIXED_AMOUNT, ignored for FREE_SHIPPING. */
  value: number;
  minSubtotalCents: number;
  /** Cap on a percentage discount, in cents. */
  maxDiscountCents: number | null;
  startsAt: Date | null;
  expiresAt: Date | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  /** How long ago the code was set up; only used to give the admin list a believable order. */
  createdDaysAgo: number;
};

export const COUPONS: readonly SeedCoupon[] = [
  {
    code: "WELCOME10",
    description: "10% off a first order",
    type: "PERCENTAGE",
    value: 10,
    minSubtotalCents: 0,
    maxDiscountCents: null,
    startsAt: null,
    expiresAt: null,
    usageLimit: null,
    perCustomerLimit: 1,
    createdDaysAgo: 410,
  },
  {
    code: "WINTER20",
    description: "20% off orders of $300 or more, up to $200 off",
    type: "PERCENTAGE",
    value: 20,
    minSubtotalCents: 30_000,
    maxDiscountCents: 20_000,
    startsAt: null,
    expiresAt: new Date("2027-01-31T23:59:59.999Z"),
    usageLimit: null,
    perCustomerLimit: null,
    createdDaysAgo: 30,
  },
  {
    code: "FIFTYOFF",
    description: "$50 off orders of $400 or more",
    type: "FIXED_AMOUNT",
    value: 5_000,
    minSubtotalCents: 40_000,
    maxDiscountCents: null,
    startsAt: null,
    expiresAt: null,
    usageLimit: null,
    perCustomerLimit: null,
    createdDaysAgo: 250,
  },
  {
    code: "FREESHIP",
    description: "Free shipping",
    type: "FREE_SHIPPING",
    value: 0,
    minSubtotalCents: 0,
    maxDiscountCents: null,
    startsAt: null,
    expiresAt: null,
    usageLimit: null,
    perCustomerLimit: null,
    createdDaysAgo: 320,
  },
  {
    code: "EXPIRED15",
    description: "15% off, June offer",
    type: "PERCENTAGE",
    value: 15,
    minSubtotalCents: 0,
    maxDiscountCents: null,
    startsAt: new Date("2026-06-01T00:00:00.000Z"),
    expiresAt: new Date("2026-06-30T23:59:59.999Z"),
    usageLimit: null,
    perCustomerLimit: null,
    createdDaysAgo: 210,
  },
  {
    code: "MAXEDOUT",
    description: "25% off, single-use code",
    type: "PERCENTAGE",
    value: 25,
    minSubtotalCents: 0,
    maxDiscountCents: null,
    startsAt: null,
    expiresAt: null,
    usageLimit: 1,
    perCustomerLimit: null,
    createdDaysAgo: 95,
  },
];
