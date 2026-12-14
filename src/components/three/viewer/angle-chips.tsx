"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

import { VIEWER_ANGLES, VIEWER_CONTROL_CLASSES, type ViewerAngle } from "./viewer-support";

/**
 * The named angles of the live view as a row of pills under the stage: Front, Three-quarter and
 * Side are the stills' own views, then Back and Top. Each glides the camera there; the one the
 * camera rests on is pressed, and a drag or a turn releases it. Off the plate the pills wear the
 * plate's own surface, outlined on hover like the thumbnails. Free of three.js.
 */

const CHIP_CLASSES = cn(
  VIEWER_CONTROL_CLASSES,
  "bg-surface backdrop-blur-none hover:bg-surface hover:shadow-[inset_0_0_0_1px_var(--color-line-strong)] aria-pressed:hover:bg-fg aria-pressed:hover:shadow-none",
);

export interface AngleChipsProps {
  /** The angle the camera rests on, or null. */
  held: ViewerAngle | null;
  onSelect: (angle: ViewerAngle) => void;
  className?: string;
}

export function AngleChips({ held, onSelect, className }: AngleChipsProps) {
  const labelId = useId();

  return (
    <div role="group" aria-labelledby={labelId} className={cn("grid grid-cols-[auto_1fr] items-start gap-x-4 sm:gap-x-5", className)}>
      <span id={labelId} className="flex min-h-11 items-center type-label text-fg-muted">
        Angles
      </span>
      <div className="flex flex-wrap gap-2">
        {VIEWER_ANGLES.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={held === key} onClick={() => onSelect(key)} className={CHIP_CLASSES}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
