import type { Metadata } from "next";
import { Suspense } from "react";

import { CouponFormSkeleton, NewCouponForm } from "@/components/admin/coupons/coupon-sheet";
import { AdminPageHeader } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "New coupon",
};

/** A new discount code (`coupons.manage`). The header is static; the form checks the session, so it streams in. */
export default function AdminNewCouponPage() {
  return (
    <>
      <AdminPageHeader
        section="coupons"
        crumbs={[{ label: "New coupon" }]}
        title="New coupon"
        lead="A code shoppers type at the cart: a percentage, an amount or free shipping, with the days and limits it keeps to."
      />
      <Suspense fallback={<CouponFormSkeleton />}>
        <NewCouponForm />
      </Suspense>
    </>
  );
}
