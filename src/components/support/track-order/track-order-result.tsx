"use client";

import { useEffect, useRef } from "react";

import { OrderTrackingView } from "@/components/orders";
import { useSmoothScroll } from "@/components/providers/smooth-scroll";
import { focusScrollTarget } from "@/components/providers/smooth-scroll-anchors";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { ORDER_STATUS_LABELS } from "@/domain/orders";
import { cn } from "@/lib/utils";
import type { OrderTrackingDTO } from "@/types/order";

import { useTrackOrder, type TrackOrderState } from "./track-order-context";

const RESULT_HEADING_ID = "track-order-result-title";

/**
 * The answer in a few words: the furthest station the order reached ("Shipped", "Out for delivery"),
 * or its status when there is no station to name (awaiting payment, cancelled, refunded).
 */
function headlineOf({ order, steps }: OrderTrackingDTO): string {
  if (order.status === "PENDING" || order.status === "CANCELLED" || order.status === "REFUNDED") {
    return ORDER_STATUS_LABELS[order.status];
  }
  const reached = steps.filter((step) => step.state !== "upcoming");
  return reached.at(-1)?.label ?? ORDER_STATUS_LABELS[order.status];
}

/** The contact form with the topic and the order filled in. */
function contactAboutOrder(orderNumber: string): string {
  return `${routes.contact()}?${new URLSearchParams({ topic: "order", order: orderNumber })}`;
}

/**
 * The order the lookup found, under the form: where it is now, then the order as the shopper follows
 * it, with its activity. When an answer arrives the page moves to it and focus lands on its heading,
 * so the next thing read is the result. A new lookup dims it until the next answer.
 */
export function TrackOrderResult() {
  const { state, isPending } = useTrackOrder();
  const { scrollTo } = useSmoothScroll();
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Effects run again when a page left in the background is shown again: answer each lookup once.
  const answeredRef = useRef<TrackOrderState | null>(null);
  const tracking = state.status === "success" ? state.data : undefined;

  useEffect(() => {
    if (!tracking || answeredRef.current === state) return;
    answeredRef.current = state;
    if (headingRef.current) focusScrollTarget(headingRef.current);
    if (sectionRef.current) scrollTo(sectionRef.current);
  }, [state, tracking, scrollTo]);

  if (!tracking) return null;

  return (
    <section
      ref={sectionRef}
      aria-labelledby={RESULT_HEADING_ID}
      aria-busy={isPending || undefined}
      className={cn("mt-section-sm scroll-mt-8 transition-opacity duration-base ease-standard", isPending && "opacity-45")}
    >
      <h2 ref={headingRef} id={RESULT_HEADING_ID} className="flex flex-col items-start gap-4">
        <span className="flex items-center gap-3 type-label text-accent">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-accent-line" />
          <span>
            Order found<span className="sr-only">:</span>
          </span>
        </span>{" "}
        <span className="text-headline">{headlineOf(tracking)}</span>
      </h2>
      <OrderTrackingView tracking={tracking} isActivityShown className="mt-10 md:mt-12" />
      <p className="mt-12 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-small text-fg-muted md:mt-16">
        <span>Something not right?</span>
        <TextLink href={contactAboutOrder(tracking.order.number)} variant="standalone">
          Ask about this order
        </TextLink>
      </p>
    </section>
  );
}
