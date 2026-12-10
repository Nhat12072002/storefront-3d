import { StatusBadge } from "@/components/admin/kit";
import type { CouponState } from "@/lib/validation/admin/coupons";

import { COUPON_STATE_LABELS, COUPON_STATE_TONES } from "./coupon-format";

/** Where a coupon stands, as the list and the coupon's page print it. */
export function CouponStateBadge({ state }: { state: CouponState }) {
  return <StatusBadge tone={COUPON_STATE_TONES[state]}>{COUPON_STATE_LABELS[state]}</StatusBadge>;
}
