"use client";

import { useRef, type PointerEvent, type Ref } from "react";

import { cn } from "@/lib/utils";

import { wrapDegrees } from "./side-names";

/**
 * The ruler under the live view: a protractor scale unrolled flat, 0 to 360 degrees of azimuth in
 * hairlines, a tick every 15°, and a needle at the heading the camera looks from (the readout's
 * AZ). A turn past 360 carries the needle off the right end and back in at the left, as on a
 * compass tape. Pressing the scale glides to that heading; dragging along it follows the pointer.
 *
 * Pointer only and hidden from assistive technology: the keyboard turns the view on its surface,
 * and the readout and the polite "Turned to" message already say where it faces. Free of three.js.
 */

const TICK_STEP = 15;
const TICK_COUNT = 360 / TICK_STEP + 1;
const LABELS = [0, 90, 180, 270, 360] as const;
/** A touch has to travel this far sideways before it scrubs, so a tap or a scroll that starts on the ruler does not. */
const TOUCH_SLOP_PX = 6;

/** Left offset of a point at `fraction` of the scale, keeping a 1 px line inside both ends. */
function along(fraction: number): string {
  return `calc(${fraction * 100}% - ${fraction}px)`;
}

function tickHeight(degrees: number): string {
  if (degrees % 90 === 0) return "h-3";
  return degrees % 45 === 0 ? "h-2" : "h-1";
}

/** Moves a needle track (ViewRulerProps.needleRef) to `azimuth`, degrees: one transform, no layout. */
export function placeNeedle(track: HTMLElement, azimuth: number): void {
  track.style.transform = `translate3d(${(wrapDegrees(azimuth) / 360) * 100}%, 0, 0)`;
}

function Needle({ className }: { className?: string }) {
  return (
    <span className={cn("absolute top-0.5 flex h-5 w-px flex-col items-center", className)}>
      <span className="size-[5px] shrink-0 rounded-full bg-current" />
      <span className="w-px flex-1 bg-current" />
    </span>
  );
}

interface Scrub {
  pointerId: number;
  isTouch: boolean;
  startX: number;
  hasMoved: boolean;
  azimuth: number;
}

export interface ViewRulerProps {
  /** The needle's track: the live view moves it with placeNeedle every frame the camera turns. */
  needleRef: Ref<HTMLSpanElement>;
  /** A press glides to `azimuth` (degrees); a drag along the scale follows it at once (`isScrubbing`) until the release. */
  onScrub: (azimuth: number, isScrubbing: boolean) => void;
  className?: string;
}

export function ViewRuler({ needleRef, onScrub, className }: ViewRulerProps) {
  const ghostRef = useRef<HTMLSpanElement>(null);
  const scrub = useRef<Scrub | null>(null);

  const azimuthAt = (element: HTMLElement, clientX: number): number => {
    const { left, width } = element.getBoundingClientRect();
    return Math.min(Math.max((clientX - left) / Math.max(width, 1), 0), 1) * 360;
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || scrub.current) return;
    const isTouch = event.pointerType === "touch";
    const azimuth = azimuthAt(event.currentTarget, event.clientX);
    event.currentTarget.setPointerCapture(event.pointerId);
    scrub.current = { pointerId: event.pointerId, isTouch, startX: event.clientX, hasMoved: false, azimuth };
    // A touch may be the start of a scroll: it only acts once it moves sideways or lifts.
    if (!isTouch) onScrub(azimuth, false);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const azimuth = azimuthAt(event.currentTarget, event.clientX);
    if (event.pointerType !== "touch" && ghostRef.current) placeNeedle(ghostRef.current, azimuth);
    const current = scrub.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (!current.hasMoved && current.isTouch && Math.abs(event.clientX - current.startX) < TOUCH_SLOP_PX) return;
    current.hasMoved = true;
    current.azimuth = azimuth;
    onScrub(azimuth, true);
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const current = scrub.current;
    if (!current || current.pointerId !== event.pointerId) return;
    scrub.current = null;
    // A drag lets go where it is (and settles onto a detent nearby); a tap glides to where it landed.
    const isTap = event.type === "pointerup" && current.isTouch && !current.hasMoved;
    if (current.hasMoved || isTap) onScrub(current.azimuth, false);
  };

  return (
    <div
      aria-hidden="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={cn("group/ruler relative h-11 w-full cursor-ew-resize touch-pan-y select-none text-fg-muted", className)}
    >
      <span className="absolute inset-x-0 top-[1.125rem] h-px bg-current opacity-60" />
      {Array.from({ length: TICK_COUNT }, (_, index) => {
        const degrees = index * TICK_STEP;
        return (
          <span
            key={degrees}
            style={{ left: along(degrees / 360) }}
            className={cn("absolute bottom-[calc(100%-1.125rem)] w-px bg-current", tickHeight(degrees), degrees % 90 !== 0 && "opacity-60")}
          />
        );
      })}
      {LABELS.map((degrees, index) => (
        <span
          key={degrees}
          style={{ left: along(degrees / 360) }}
          className={cn(
            "absolute top-6 type-label",
            index === 0 ? "" : index === LABELS.length - 1 ? "-translate-x-full" : "-translate-x-1/2",
          )}
        >
          {String(degrees).padStart(3, "0")}
        </span>
      ))}
      {/* The needles move inside a clip, so a heading near 0 shows at one end and comes back at the other. */}
      <span className="pointer-events-none absolute inset-x-0 top-0 h-7 overflow-hidden">
        <span
          ref={ghostRef}
          className="absolute inset-0 text-line-strong opacity-0 transition-opacity duration-fast pointer-fine:group-hover/ruler:opacity-100"
        >
          <Needle className="left-0" />
        </span>
        <span ref={needleRef} className="absolute inset-0 text-fg">
          <Needle className="left-0" />
          <Needle className="-left-full" />
        </span>
      </span>
    </div>
  );
}
