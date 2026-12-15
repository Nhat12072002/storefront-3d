"use client";

import { useId, type Ref } from "react";

import type { PartEntry } from "@/lib/three/product-parts";
import { cn } from "@/lib/utils";

import { VIEWER_CONTROL_CLASSES } from "./viewer-support";

/**
 * The parts of the product in the live view, as a row of numbered pills under the angles: one
 * glides the camera round to face its part (opening the cups first for a part hidden at rest, such
 * as the driver) and marks it on the stage with the same number; pressed again, it lets the part
 * go. Each pill is named with its note from the spec sheet ("3 Driver, 35 mm dynamic"); the note
 * of the marked part is also written out under the row. Free of three.js.
 */

const PILL_CLASSES = cn(
  VIEWER_CONTROL_CLASSES,
  "gap-2 bg-surface pl-2 backdrop-blur-none hover:bg-surface hover:shadow-[inset_0_0_0_1px_var(--color-line-strong)] aria-pressed:hover:bg-fg aria-pressed:hover:shadow-none",
);

/** The part's number in a hairline circle, in the pill's own colour (so it inverts when pressed). */
function PartNumber({ number }: { number: number }) {
  return (
    <span aria-hidden="true" className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-current type-figure text-[0.6875rem] leading-none">
      {number}
    </span>
  );
}

/** "3 Driver, 35 mm dynamic": the number, the name and the note, as the pill is announced. */
export function partLabel(number: number, entry: PartEntry): string {
  return entry.note ? `${number} ${entry.name}, ${entry.note}` : `${number} ${entry.name}`;
}

export interface ViewerPartsProps {
  parts: readonly PartEntry[];
  /** The marked part (PartEntry.part), or null. */
  marked: string | null;
  onSelect: (entry: PartEntry) => void;
  className?: string;
}

export function ViewerParts({ parts, marked, onSelect, className }: ViewerPartsProps) {
  const labelId = useId();
  const markedIndex = parts.findIndex((entry) => entry.part === marked);
  const markedEntry = markedIndex >= 0 ? parts[markedIndex] : null;

  return (
    <div role="group" aria-labelledby={labelId} className={cn("grid grid-cols-[auto_1fr] items-start gap-x-4 sm:gap-x-5", className)}>
      <span id={labelId} className="flex min-h-11 items-center type-label text-fg-muted">
        Parts
      </span>
      <div>
        <div className="flex flex-wrap gap-2">
          {parts.map((entry, index) => (
            <button
              key={entry.part}
              type="button"
              aria-pressed={entry.part === marked}
              aria-label={partLabel(index + 1, entry)}
              onClick={() => onSelect(entry)}
              className={PILL_CLASSES}
            >
              <PartNumber number={index + 1} />
              {entry.name}
            </button>
          ))}
        </div>
        {/* The marked part's note; the pills already carry it for assistive technology. */}
        <p aria-hidden="true" className="mt-2 min-h-5 type-label text-fg-muted">
          {markedEntry?.note ? (
            <>
              <span className="type-figure text-fg">{String(markedIndex + 1).padStart(2, "0")}</span> {markedEntry.note}
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}

export interface ViewerPartDotProps {
  /** Moved onto the part by the canvas (PartMarker), shown while the part is in front of the camera. */
  dotRef: Ref<HTMLSpanElement>;
  /** The marked part's number, or null. */
  number: number | null;
}

/**
 * The numbered dot on the stage, over the canvas. It stays mounted (the canvas holds on to it) and
 * shows only while a part is marked and in view.
 */
/** Off the stage until the canvas has placed it (the canvas writes its transform from then on). */
const PARKED = { transform: "translate3d(-200px, -200px, 0)" } as const;

export function ViewerPartDot({ dotRef, number }: ViewerPartDotProps) {
  return (
    <span ref={dotRef} aria-hidden="true" className="group/part pointer-events-none absolute top-0 left-0 z-raised" style={PARKED}>
      <span
        className={cn(
          "absolute top-0 left-0 flex size-6 -translate-x-1/2 -translate-y-1/2 scale-50 items-center justify-center rounded-full bg-fg type-figure text-[0.6875rem] leading-none text-ground opacity-0 shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ground)_70%,transparent)] transition-[opacity,scale] duration-base ease-out",
          number !== null && "group-data-[shown]/part:scale-100 group-data-[shown]/part:opacity-100",
        )}
      >
        {number}
      </span>
    </span>
  );
}
