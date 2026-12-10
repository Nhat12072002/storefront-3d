import { ArrowLeft } from "lucide-react";

import { OrderTrackingView } from "@/components/orders";
import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { TextLink } from "@/components/ui/text-link";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import type { OrderDetailDTO, OrderTrackingDTO } from "@/types/order";

import { CancelOrder } from "./cancel-order";
import { OrderHeading } from "./order-heading";

/** What cancelling does to the money of this order, in one sentence. */
function paymentNoteOf(order: OrderDetailDTO): string {
  if (order.status === "PENDING") return "Nothing has been charged.";
  if (order.isDemoPayment) return "It was a demo payment, so no money moves.";
  return "The payment goes back to the card you paid with.";
}

function BackToOrders() {
  return (
    <TextLink href={routes.accountOrders()} variant="quiet" className="gap-2 type-label">
      <ArrowLeft {...ICON_PROPS} className="size-4" />
      All orders
    </TextLink>
  );
}

export interface OrderDetailProps {
  tracking: OrderTrackingDTO;
  /** True while the customer may still cancel (`canCustomerCancel`), decided on the server. */
  canCancel: boolean;
}

/**
 * One order of the account: its number as the heading, the way to cancel it while nothing is
 * packed, then the order as the shopper follows it (journey, activity, items, totals, delivery),
 * and who to ask about it.
 */
export function OrderDetail({ tracking, canCancel }: OrderDetailProps) {
  const { order } = tracking;
  return (
    <>
      <BackToOrders />
      {/* The number keeps the full width, so it stays on one line. */}
      <div className="mt-6 md:mt-8">
        <OrderHeading number={order.number} status={order.status} />
      </div>
      {canCancel ? (
        <CancelOrder orderNumber={order.number} paymentNote={paymentNoteOf(order)} className="mt-8 md:mt-10" />
      ) : null}
      <OrderTrackingView tracking={tracking} isActivityShown className="mt-10 md:mt-14" />
      <p className="mt-14 max-w-[52ch] border-t border-line pt-6 text-small text-fg-muted md:mt-20">
        A question about this order? Write to the studio at{" "}
        <a
          href={`mailto:${STORE.supportEmail}?subject=${encodeURIComponent(`Order ${order.number}`)}`}
          className="text-accent underline decoration-current/35 underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current"
        >
          {STORE.supportEmail}
        </a>{" "}
        or through the <TextLink href={routes.contact()}>contact page</TextLink>, and quote{" "}
        <span className="type-figure text-fg">{order.number}</span>.
      </p>
    </>
  );
}

/** The page's frame while the order streams in. */
export function OrderDetailSkeleton() {
  return (
    <div role="status" className="flex flex-col">
      <VisuallyHidden>Loading the order</VisuallyHidden>
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-8 h-3 w-16" />
      <Skeleton className="mt-5 h-12 w-72 md:h-24 md:w-[34rem]" />
      <div className="mt-10 flex flex-col gap-8 border-y border-line py-8 md:mt-14 md:py-10">
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-16 w-full" />
      </div>
      <div className="mt-12 grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-48 lg:col-span-7" />
        <Skeleton className="h-48 lg:col-span-4 lg:col-start-9" />
      </div>
    </div>
  );
}
