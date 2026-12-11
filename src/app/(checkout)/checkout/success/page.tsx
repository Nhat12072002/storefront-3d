import type { Metadata } from "next";
import { Suspense } from "react";

import { ReloadOnRestore } from "@/components/account/reload-on-restore";
import { OrderTrackingView } from "@/components/orders";
import { ButtonLink } from "@/components/ui/button-link";
import { Container } from "@/components/ui/layout";
import { Skeleton } from "@/components/ui/skeleton";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import { isOrderNumber, normalizeOrderNumber } from "@/domain/orders";
import { getPlacedOrder } from "@/server/checkout";

export const metadata: Metadata = {
  title: "Order confirmed",
  robots: { index: false, follow: false },
};

type SuccessPageProps = PageProps<"/checkout/success">;

/**
 * The order is not one this visitor may see (or the link is wrong): no details, and the same words
 * whatever the reason, so the page never tells whether the number exists or belongs to an account.
 * Signing in comes back here, where an account's own order then opens.
 */
function OrderNotShown({ number }: { number: string | null }) {
  return (
    <div className="flex flex-col items-start gap-6 py-16 md:py-24">
      <h1 className="max-w-[20ch] text-display">We can’t show that order here.</h1>
      <p className="max-w-[46ch] text-lead text-fg-muted">
        An order placed while signed in opens once you sign in to that account; a guest’s order, on the device it
        was placed from. Either can be looked up with its number and email.
      </p>
      <div className="flex flex-wrap items-center gap-6">
        <ButtonLink href={routes.trackOrder()} size="lg">
          Track an order
        </ButtonLink>
        <TextLink href={routes.signIn(number ? routes.checkoutSuccess(number) : undefined)} variant="standalone">
          Sign in
        </TextLink>
      </div>
    </div>
  );
}

async function Confirmation({ searchParams }: Pick<SuccessPageProps, "searchParams">) {
  const raw = (await searchParams).order;
  const number = Array.isArray(raw) ? raw[0] : raw;
  const tracking = number ? await getPlacedOrder(number) : null;
  if (!tracking) {
    const wellFormed = number ? normalizeOrderNumber(number) : "";
    return <OrderNotShown number={isOrderNumber(wellFormed) ? wellFormed : null} />;
  }

  const firstName = tracking.order.shippingAddress.firstName;
  return (
    <>
      {/* A copy the browser brings back after its reader left (a shared computer) asks the server again. */}
      <ReloadOnRestore />
      <div className="flex flex-col items-start gap-6 pt-6 pb-12 md:pt-10 md:pb-16">
        <p className="flex items-center gap-3 type-label text-accent">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-accent-line" />
          Order confirmed
        </p>
        <h1 className="max-w-[16ch] text-display">Thank you, {firstName}.</h1>
        <p className="max-w-[48ch] text-lead text-fg-muted">
          The receipt is on its way to {tracking.order.email}. {STORE.demoNotice}
        </p>
      </div>
      <OrderTrackingView tracking={tracking} />
      <div className="mt-14 flex flex-wrap items-center gap-6 md:mt-20">
        <ButtonLink href={routes.shop()} size="lg">
          Keep browsing
        </ButtonLink>
        <TextLink href={routes.trackOrder()} variant="standalone">
          Track an order later
        </TextLink>
      </div>
    </>
  );
}

/** After the order: the thanks, then the order exactly as it will be followed. */
export default function CheckoutSuccessPage({ searchParams }: SuccessPageProps) {
  return (
    <Container className="pt-8 pb-section-sm md:pt-12">
      <Suspense fallback={<Skeleton className="h-[60svh]" />}>
        <Confirmation searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
