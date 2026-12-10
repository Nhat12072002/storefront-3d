/**
 * How the coupon pages word a coupon: its kind, what it takes off and on which orders, when it
 * works, how often it has been used and where it stands. Pure, safe on the server and the client.
 */
import type { CountNoun, StatusTone } from "@/components/admin/kit";
import { formatCount, formatCountNoun } from "@/components/admin/kit/format";
import { STORE } from "@/config/store";
import { DiscountType } from "@/generated/prisma/enums";
import { formatMoney, type Money } from "@/lib/money";
import { lastValidDay, type CouponState } from "@/lib/validation/admin/coupons";

export const DISCOUNT_TYPE_LABELS: Readonly<Record<DiscountType, string>> = {
  [DiscountType.PERCENTAGE]: "Percentage",
  [DiscountType.FIXED_AMOUNT]: "Fixed amount",
  [DiscountType.FREE_SHIPPING]: "Free shipping",
};

export const COUPON_STATE_LABELS: Readonly<Record<CouponState, string>> = {
  active: "Active",
  scheduled: "Scheduled",
  expired: "Expired",
  disabled: "Disabled",
  "used-up": "Used up",
};

/** A working code stands out, one waiting to start is blueprint, a spent one warns; the rest go quiet. */
export const COUPON_STATE_TONES: Readonly<Record<CouponState, StatusTone>> = {
  active: "positive",
  scheduled: "accent",
  "used-up": "warning",
  expired: "neutral",
  disabled: "neutral",
};

interface CouponOffer {
  type: DiscountType;
  /** Whole percent, cents, or 0 for free shipping. */
  value: number;
}

/** "20% off", "$50 off", "Free shipping": the discount in the words of the store's coupon descriptions. */
export function formatCouponOffer({ type, value }: CouponOffer): string {
  if (type === DiscountType.PERCENTAGE) return `${value}% off`;
  if (type === DiscountType.FIXED_AMOUNT) return `${formatMoney(value)} off`;
  return "Free shipping";
}

interface CouponTerms extends CouponOffer {
  minSubtotal: Money;
  maxDiscount: Money | null;
}

/**
 * "20% off orders of $300 or more, up to $200 off", "Free shipping on orders of $100 or more": the
 * offer with its conditions, written like the seeded descriptions. A cap only bounds a percentage.
 */
export function formatCouponTerms(coupon: CouponTerms): string {
  const linkWord = coupon.type === DiscountType.FREE_SHIPPING ? " on" : "";
  const scope = coupon.minSubtotal > 0 ? `${linkWord} orders of ${formatMoney(coupon.minSubtotal)} or more` : "";
  const cap =
    coupon.type === DiscountType.PERCENTAGE && coupon.maxDiscount !== null ? `, up to ${formatMoney(coupon.maxDiscount)} off` : "";
  return `${formatCouponOffer(coupon)}${scope}${cap}`;
}

const DAY_FORMAT = new Intl.DateTimeFormat(STORE.locale, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

interface CouponWindow {
  /** ISO 8601, inclusive. */
  startsAt: string | null;
  /** ISO 8601, exclusive: the last moment of the last valid day. */
  expiresAt: string | null;
}

/**
 * "Jun 1 – 30, 2025", "From Jan 5, 2027", "Until Dec 31, 2026", "Always": the days a coupon works, in
 * UTC like every date the store prints. The end shown is the last day it works.
 */
export function formatCouponWindow({ startsAt, expiresAt }: CouponWindow): string {
  const start = startsAt ? new Date(startsAt) : null;
  const lastDay = expiresAt ? lastValidDay(new Date(expiresAt)) : null;
  if (start && lastDay) {
    // formatRange refuses a range that runs backwards; the form never stores one, older data might.
    return start <= lastDay ? DAY_FORMAT.formatRange(start, lastDay) : `${DAY_FORMAT.format(start)} – ${DAY_FORMAT.format(lastDay)}`;
  }
  if (start) return `From ${DAY_FORMAT.format(start)}`;
  if (lastDay) return `Until ${DAY_FORMAT.format(lastDay)}`;
  return "Always";
}

const USE_NOUN: CountNoun = { one: "use", other: "uses" };

/** "07 / 10", "34 / ∞": uses over the limit in figures, and `spoken`, the same in words for screen readers. */
export function formatCouponUses(usageCount: number, usageLimit: number | null): { shown: string; spoken: string } {
  const uses = formatCountNoun(usageCount, USE_NOUN);
  return usageLimit === null
    ? { shown: `${formatCount(usageCount)} / ∞`, spoken: `${uses}, no limit` }
    : { shown: `${formatCount(usageCount)} / ${formatCount(usageLimit)}`, spoken: `${uses} of ${usageLimit} allowed` };
}
