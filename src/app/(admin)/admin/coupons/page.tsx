import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { CouponList, CouponListSkeleton } from "@/components/admin/coupons/coupon-list";
import { AdminPageHeader } from "@/components/admin/kit";
import { ButtonLink } from "@/components/ui/button-link";
import { ICON_PROPS } from "@/components/ui/icon";
import { routes } from "@/config/routes";

export const metadata: Metadata = {
  title: "Coupons",
};

/** Every discount code. The header is static; the list reads the session and the coupons, so it streams in. */
export default function AdminCouponsPage({ searchParams }: PageProps<"/admin/coupons">) {
  return (
    <>
      <AdminPageHeader
        section="coupons"
        title="Coupons"
        lead="The codes shoppers type at the cart. A code that orders have used stays for their records: disable it to stop it."
        actions={
          <ButtonLink
            href={routes.adminCouponNew()}
            size="sm"
            isMagnetic={false}
            iconStart={<Plus {...ICON_PROPS} className="size-4" />}
          >
            New coupon
          </ButtonLink>
        }
      />
      <Suspense fallback={<CouponListSkeleton />}>
        <CouponList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
