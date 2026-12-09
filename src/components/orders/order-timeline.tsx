"use client";

import { Truck } from "lucide-react";
import { useRef } from "react";

import { useReveal } from "@/components/motion/use-reveal";
import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { OrderEventDTO, TrackingStepDTO } from "@/types/order";

import { formatOrderDateTime, formatShortDate } from "./format";

/** State attribute the draw-in keys on (set by useReveal: "pending" while below the fold, then "shown"). */
const DRAW_ATTRIBUTE = "data-timeline";
/** Milliseconds between one travelled segment and the next, so the line runs along the steps. */
const SEGMENT_STAGGER_MS = 140;
const STEP_NUMBER_DIGITS = 2;

const STATE_SPOKEN: Readonly<Record<TrackingStepDTO["state"], string>> = {
  done: "completed",
  current: "current step",
  upcoming: "not reached yet",
};

export interface OrderTimelineProps {
  /** The six tracking steps from `OrderTrackingDTO.steps`. */
  steps: readonly TrackingStepDTO[];
  /** Customer-visible order events; shown as a log under the steps, newest first. */
  events?: readonly OrderEventDTO[];
  /** "Estimated delivery 12–15 Dec" (`OrderTrackingDTO.etaLabel`). */
  etaLabel?: string | null;
  /** Why the journey stopped ("Cancelled on Oct 5, 2026"), for cancelled, refunded and returned orders. */
  haltedLabel?: string | null;
  className?: string;
}

/**
 * The order's journey as a measured line: six stations from "Order placed" to "Delivered". The stretch
 * already travelled is drawn in blueprint and draws itself in when the timeline is scrolled to; the
 * current station carries a target mark. Horizontal from md, vertical on phones. Screen readers get an
 * ordered list with each step's state, and `aria-current="step"` on the current one.
 */
export function OrderTimeline({ steps, events, etaLabel, haltedLabel, className }: OrderTimelineProps) {
  const ref = useRef<HTMLDivElement>(null);
  useReveal(ref, { attribute: DRAW_ATTRIBUTE });

  return (
    <div ref={ref} className={cn("flex flex-col gap-8", className)}>
      <ol aria-label="Order progress" className="grid grid-cols-1 md:grid-cols-6">
        {steps.map((step, index) => (
          <TimelineStep
            key={step.key}
            step={step}
            index={index}
            isTravelledAfter={isTravelled(steps[index + 1])}
            isLast={index === steps.length - 1}
            isHalted={Boolean(haltedLabel)}
          />
        ))}
      </ol>
      {etaLabel || haltedLabel ? (
        <p className={cn("flex items-center gap-2.5 type-label", haltedLabel ? "text-fg-muted" : "text-accent")}>
          {haltedLabel ? null : <Truck {...ICON_PROPS} className="size-4 shrink-0" />}
          <span>{haltedLabel ?? etaLabel}</span>
        </p>
      ) : null}
      {events && events.length > 0 ? <EventLog events={events} /> : null}
    </div>
  );
}

function isTravelled(step: TrackingStepDTO | undefined): boolean {
  return step !== undefined && step.state !== "upcoming";
}

/** What a station without a timestamp says: reached but not recorded, still ahead, or never to come. */
function stepNote(step: TrackingStepDTO, isHalted: boolean): string {
  if (step.state !== "upcoming") return "Done";
  return isHalted ? "—" : "Next";
}

interface TimelineStepProps {
  step: TrackingStepDTO;
  index: number;
  /** The segment to the next station is travelled (the next step is done or current). */
  isTravelledAfter: boolean;
  isLast: boolean;
  /** The journey stopped (cancelled, refunded, returned): stations ahead will not be reached. */
  isHalted: boolean;
}

function TimelineStep({ step, index, isTravelledAfter, isLast, isHalted }: TimelineStepProps) {
  const isCurrent = step.state === "current";
  const isUpcoming = step.state === "upcoming";

  return (
    <li
      aria-current={isCurrent ? "step" : undefined}
      className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4 pb-7 last:pb-0 md:block md:pr-4 md:pb-0"
    >
      {isLast ? null : <Segment isTravelled={isTravelledAfter} index={index} />}
      <span aria-hidden="true" className="relative flex size-6 items-center justify-center">
        <StationMark state={step.state} />
      </span>
      <div className="flex flex-col gap-1 md:mt-4">
        <span aria-hidden="true" className={cn("type-label type-figure", isCurrent ? "text-accent" : "text-fg-muted")}>
          {String(index + 1).padStart(STEP_NUMBER_DIGITS, "0")}
        </span>
        <span className={cn("text-small font-medium", isUpcoming ? "text-fg-muted" : "text-fg")}>{step.label}</span>
        <span className="type-label text-fg-muted">
          {step.at ? <time dateTime={step.at}>{formatShortDate(step.at)}</time> : stepNote(step, isHalted)}
        </span>
        <span className="sr-only">{STATE_SPOKEN[step.state]}</span>
      </div>
    </li>
  );
}

/** Hairline from this station to the next: muted underneath, blueprint on top where it was travelled. */
function Segment({ isTravelled, index }: { isTravelled: boolean; index: number }) {
  return (
    <span
      aria-hidden="true"
      className="absolute top-6 bottom-0 left-3 w-px -translate-x-1/2 md:top-3 md:right-0 md:bottom-auto md:left-6 md:h-px md:w-auto md:translate-x-0 md:-translate-y-1/2"
    >
      <span className="absolute inset-0 bg-line" />
      {isTravelled ? (
        <span
          className="absolute inset-0 origin-top bg-accent-line transition-[scale] duration-draw ease-draw in-data-[timeline=pending]:transition-none in-data-[timeline=pending]:scale-[1_0] md:origin-left md:in-data-[timeline=pending]:scale-[0_1]"
          style={{ transitionDelay: `${index * SEGMENT_STAGGER_MS}ms` }}
        />
      ) : null}
    </span>
  );
}

function StationMark({ state }: { state: TrackingStepDTO["state"] }) {
  if (state === "current") {
    // A target: hairline ring around a hollow station with a blueprint centre.
    return (
      <>
        <span className="absolute inset-0 rounded-full border border-accent-line/35" />
        <span className="relative flex size-3.5 items-center justify-center rounded-full border border-accent-line bg-ground">
          <span className="size-1.5 rounded-full bg-accent-line" />
        </span>
      </>
    );
  }
  if (state === "done") return <span className="size-2.5 rounded-full bg-accent-line" />;
  return <span className="size-2.5 rounded-full border border-line-strong bg-ground" />;
}

function EventLog({ events }: { events: readonly OrderEventDTO[] }) {
  const newestFirst = [...events].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="flex flex-col gap-3">
      <p className="type-label text-fg-muted">Activity</p>
      <ol className="border-t border-line">
        {newestFirst.map((event) => (
          <li
            key={event.id}
            className="grid gap-1 border-b border-line py-3 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:gap-6"
          >
            <time dateTime={event.createdAt} className="type-figure text-caption text-fg-muted">
              {formatOrderDateTime(event.createdAt)}
            </time>
            <span className="text-small text-fg">{event.message}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
