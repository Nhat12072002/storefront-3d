import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const FIGURE_DIGITS = 2;

export interface FigureLabelProps {
  /** Figure number on the page, from 1: "Fig. 02". */
  index: number;
  /** What the figure shows: "Three-quarter view". */
  title: string;
  /** Right-hand note: a colour name, a count. */
  aside?: ReactNode;
  className?: string;
}

/**
 * The title line of a figure on a technical sheet: "FIG. 02 — THREE-QUARTER VIEW" on the left, a
 * short note on the right, a hairline under both. It names the picture, so pictures need no caption.
 */
export function FigureLabel({ index, title, aside, className }: FigureLabelProps) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 border-b border-line pb-3 type-label text-fg-muted",
        className,
      )}
    >
      {/* The space outside the hidden dash keeps "Fig. 01 Front view" apart for screen readers; on screen it collapses into the dash's own. */}
      <span className="truncate">
        <span className="type-figure text-fg">Fig. {String(index).padStart(FIGURE_DIGITS, "0")}</span>{" "}
        <span aria-hidden="true"> — </span>
        <span>{title}</span>
      </span>
      {aside ? <span className="shrink-0 text-right">{aside}</span> : null}
    </div>
  );
}
