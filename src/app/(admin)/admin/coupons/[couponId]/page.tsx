import type { Metadata } from "next";
import { Suspense } from "react";

import { CouponSheet, CouponSheetSkeleton } from "@/components/admin/coupons/coupon-sheet";

export const metadata: Metadata = {
  title: "Coupon",
};

/**
 * One coupon. The id is a runtime param (none is listed ahead of time) and the coupon is request
 * data, judged against the clock of the request, so both are read under the page's <Suspense>.
 */
export default function AdminCouponPage({ params }: PageProps<"/admin/coupons/[couponId]">) {
  return (
    <Suspense fallback={<CouponSheetSkeleton />}>
      <CouponSheet params={params} />
    </Suspense>
  );
}
