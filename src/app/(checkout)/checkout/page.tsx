import type { Metadata } from "next";
import { Suspense } from "react";

import { CheckoutView } from "@/components/checkout/checkout-view";
import { ButtonLink } from "@/components/ui/button-link";
import { Container } from "@/components/ui/layout";
import { Skeleton } from "@/components/ui/skeleton";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";
import { routes } from "@/config/routes";
import { getCheckoutContext } from "@/server/checkout";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

function CheckoutSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-4 gap-x-gutter gap-y-10 md:grid-cols-8 lg:grid-cols-12">
      <div className="col-span-4 flex flex-col gap-6 md:col-span-8 lg:col-span-7">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-40" />
        ))}
      </div>
      <Skeleton className="col-span-4 h-96 md:col-span-8 lg:col-span-4 lg:col-start-9" />
    </div>
  );
}

/** Nothing to check out: say so and point back to the range. */
function EmptyCheckout({ reason }: { reason: string }) {
  return (
    <div className="flex flex-col items-start gap-6 py-16 md:py-24">
      <h1 className="max-w-[18ch] text-display">Nothing to check out yet.</h1>
      <p className="max-w-[44ch] text-lead text-fg-muted">{reason}</p>
      <ButtonLink href={routes.shop()} size="lg">
        Back to the shop
      </ButtonLink>
    </div>
  );
}

async function CheckoutContent() {
  const context = await getCheckoutContext();
  if (context.cart.lines.length === 0) {
    return <EmptyCheckout reason={context.blockingReason ?? "Your cart is empty."} />;
  }
  return (
    <>
      <h1 className="sr-only">Checkout</h1>
      <CheckoutView context={context} />
    </>
  );
}

/** The focused checkout: one page, five numbered steps, the summary beside them. */
export default function CheckoutPage() {
  return (
    <main id={MAIN_CONTENT_ID} className="flex-1">
      <Container className="pt-8 pb-section-sm md:pt-12">
        <Suspense fallback={<CheckoutSkeleton />}>
          <CheckoutContent />
        </Suspense>
      </Container>
    </main>
  );
}
