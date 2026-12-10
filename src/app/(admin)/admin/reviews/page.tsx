import type { Metadata } from "next";
import { Suspense } from "react";

import { PendingReviewsMeta, ReviewList, ReviewListSkeleton } from "@/components/admin/engagement/review-list";
import { AdminPageHeader } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Reviews",
};

/**
 * Review moderation. The header is static; the pending count and the list read the session and the
 * database, so each streams in under its own <Suspense>.
 */
export default function AdminReviewsPage({ searchParams }: PageProps<"/admin/reviews">) {
  return (
    <>
      <AdminPageHeader
        section="reviews"
        title="Reviews"
        meta={
          <Suspense fallback={null}>
            <PendingReviewsMeta />
          </Suspense>
        }
        lead="What customers write about the products, pending first. Only published reviews show on the product page and count toward its rating."
      />
      <Suspense fallback={<ReviewListSkeleton />}>
        <ReviewList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
