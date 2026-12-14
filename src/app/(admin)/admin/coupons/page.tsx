import type { Metadata } from "next";
import { Suspense } from "react";

import { CouponList, CouponListSkeleton, NewCouponLink } from "@/components/admin/coupons/coupon-list";
import { AdminPageHeader } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Coupons",
};

/**
 * Every discount code. The header is static; "New coupon" shows only to a role that may create one,
 * and the list reads the session and the coupons, so both stream in.
 */
export default function AdminCouponsPage({ searchParams }: PageProps<"/admin/coupons">) {
  return (
    <>
      <AdminPageHeader
        section="coupons"
        title="Coupons"
        lead="The codes shoppers type at the cart. A code that orders have used stays for their records: disable it to stop it."
        actions={
          <Suspense fallback={null}>
            <NewCouponLink />
          </Suspense>
        }
      />
      <Suspense fallback={<CouponListSkeleton />}>
        <CouponList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
