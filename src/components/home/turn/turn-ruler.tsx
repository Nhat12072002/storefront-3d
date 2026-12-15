"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type Ref } from "react";

import { cn } from "@/lib/utils";

/**
 * The ruler under the stage, and the turn's one control: an APG slider from 0° to 360°. The page's
 * scroll position stays the single source of truth: every key and pointer move scrolls the page to
 * the progress that shows the chosen angle, and the scroll driver moves the camera, the dial and
 * this thumb from there (TurnInstruments). The ruler takes `touch-action: none` so a drag on it
 * scrubs; the page and the stage keep native scrolling.
 */

const FULL_TURN = 360;
const ARROW_STEP = 5;
/** A pointer that moves this far after pressing scrubs; less is a press that glides to its angle. */
const DRAG_THRESHOLD_PX = 3;
/** First paint of the filled length; the driver writes the transform from then on (never a class, which React could reset). */
const EMPTY_FILL = { transform: "scaleX(0)" } as const;

/** Ticks every 5°: short; every 45°: longer; at each stop: full height. */
function tickPath(stops: readonly number[]): string {
  const segments: string[] = [];
  for (let theta = 0; theta <= FULL_TURN; theta += ARROW_STEP) {
    const length = stops.includes(theta) ? 12 : theta % 45 === 0 ? 8 : 4;
    segments.push(`M${theta} 0V${length}`);
  }
  return segments.join("");
}

export interface TurnRulerControl {
  /** The angle a key steps from: where the page is going if it is still gliding there. */
  baseTheta: () => number;
  /** Scrolls the page to the progress that shows `theta`. */
  scrollToTheta: (theta: number, options?: { immediate?: boolean }) => void;
}

export interface TurnRulerProps {
  stops: readonly { theta: number; label: string }[];
  control: TurnRulerControl;
  /** Written by the scroll driver: aria values, thumb and filled length. */
  sliderRef: Ref<HTMLDivElement>;
  thumbRef: Ref<HTMLDivElement>;
  fillRef: Ref<HTMLDivElement>;
  /** Initial accessible values (the server render and the first paint). */
  initialValueText: string;
  className?: string;
}

function nextOnGrid(theta: number, direction: 1 | -1): number {
  const steps = theta / ARROW_STEP;
  const next = direction > 0 ? Math.floor(steps + 1e-6) + 1 : Math.ceil(steps - 1e-6) - 1;
  return Math.min(Math.max(next * ARROW_STEP, 0), FULL_TURN);
}

function adjacentStop(theta: number, stops: readonly number[], direction: 1 | -1): number {
  const SLACK = 0.5;
  if (direction > 0) return stops.find((stop) => stop > theta + SLACK) ?? stops[stops.length - 1] ?? FULL_TURN;
  return [...stops].reverse().find((stop) => stop < theta - SLACK) ?? stops[0] ?? 0;
}

export function TurnRuler({ stops, control, sliderRef, thumbRef, fillRef, initialValueText, className }: TurnRulerProps) {
  const drag = useRef<{ pointerId: number; startX: number; isScrubbing: boolean } | null>(null);
  const stopAngles = stops.map((stop) => stop.theta);

  const thetaAt = (element: HTMLElement, clientX: number) => {
    const rect = element.getBoundingClientRect();
    const share = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    return Math.min(Math.max(share, 0), 1) * FULL_TURN;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const base = control.baseTheta();
    let goal: number | null = null;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        goal = nextOnGrid(base, 1);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        goal = nextOnGrid(base, -1);
        break;
      case "PageUp":
        goal = adjacentStop(base, stopAngles, 1);
        break;
      case "PageDown":
        goal = adjacentStop(base, stopAngles, -1);
        break;
      case "Home":
        goal = 0;
        break;
      case "End":
        goal = FULL_TURN;
        break;
      default:
        return;
    }
    event.preventDefault();
    control.scrollToTheta(goal);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, startX: event.clientX, isScrubbing: false };
    control.scrollToTheta(thetaAt(event.currentTarget, event.clientX));
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (!current.isScrubbing && Math.abs(event.clientX - current.startX) < DRAG_THRESHOLD_PX) return;
    current.isScrubbing = true;
    control.scrollToTheta(thetaAt(event.currentTarget, event.clientX), { immediate: true });
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };

  return (
    <div
      ref={sliderRef}
      role="slider"
      tabIndex={0}
      aria-label="Turn"
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={FULL_TURN}
      aria-valuenow={0}
      aria-valuetext={initialValueText}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      className={cn("group/ruler relative h-11 cursor-pointer touch-none outline-offset-4 select-none md:h-12", className)}
    >
      <svg
        viewBox={`0 0 ${FULL_TURN} 12`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-3 w-full overflow-visible"
      >
        <path d={tickPath(stopAngles)} vectorEffect="non-scaling-stroke" className="stroke-line-strong" fill="none" />
      </svg>
      <div aria-hidden="true" className="absolute inset-x-0 top-3 h-px bg-line-strong" />
      <div ref={fillRef} aria-hidden="true" className="absolute inset-x-0 top-[11px] h-0.5 origin-left bg-fg" style={EMPTY_FILL} />
      <div ref={thumbRef} aria-hidden="true" className="absolute inset-x-0 top-0 h-full">
        <span className="absolute top-[-5px] left-0 h-[21px] w-0.5 -translate-x-1/2 bg-fg transition-[height] duration-fast group-hover/ruler:h-6" />
        <span className="absolute top-[-9px] left-0 size-2 -translate-x-1/2 rotate-45 bg-fg" />
      </div>
      {stops.map((stop, position) => {
        const isFirst = position === 0;
        const isLast = position === stops.length - 1;
        return (
          <span
            key={stop.theta}
            aria-hidden="true"
            className={cn(
              // Phones show the chapter under the ruler instead: five labels would collide there.
              "absolute top-6 type-label whitespace-nowrap text-fg-muted max-md:hidden",
              isFirst ? "" : isLast ? "-translate-x-full" : "-translate-x-1/2",
            )}
            style={{ left: `${(stop.theta / FULL_TURN) * 100}%` }}
          >
            {stop.label}
          </span>
        );
      })}
    </div>
  );
}
