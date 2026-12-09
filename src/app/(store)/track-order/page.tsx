import { Suspense } from "react";

import { contentMetadata } from "@/components/content/content-metadata";
import { PageTransition } from "@/components/motion/page-transition";
import { FieldSkeleton, FormSkeleton } from "@/components/support/form-skeleton";
import { orderNumberFromLink } from "@/components/support/link-params";
import { TrackOrderForm } from "@/components/support/track-order/track-order-form";
import { TrackOrderSheet } from "@/components/support/track-order/track-order-sheet";
import { routes } from "@/config/routes";

export const metadata = contentMetadata({
  title: "Track an order",
  description: "Follow an order with its number and the email address it was placed with: where it is now, what is in it and where it goes.",
  path: routes.trackOrder(),
});

type TrackOrderPageProps = PageProps<"/track-order">;

async function PrefilledTrackOrderForm({ searchParams }: Pick<TrackOrderPageProps, "searchParams">) {
  const { order } = await searchParams;
  return <TrackOrderForm defaultOrderNumber={orderNumberFromLink(order)} />;
}

/**
 * Order tracking for guests and customers alike. The sheet is prerendered; only the form waits for
 * the link, which may carry the order number (`?order=SOT-7K4P2Q`).
 */
export default function TrackOrderPage({ searchParams }: TrackOrderPageProps) {
  return (
    <PageTransition>
      <TrackOrderSheet
        form={
          <Suspense
            fallback={
              <FormSkeleton>
                <FieldSkeleton />
                <FieldSkeleton />
              </FormSkeleton>
            }
          >
            <PrefilledTrackOrderForm searchParams={searchParams} />
          </Suspense>
        }
      />
    </PageTransition>
  );
}
