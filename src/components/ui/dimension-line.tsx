"use client";

import { useRef } from "react";

import { useReveal } from "@/components/motion/use-reveal";
import type { DrawReveal } from "@/components/ui/annotation";
import { cn, cssVars } from "@/lib/utils";

export interface DimensionLineProps {
  /** The measurement as printed: "180 mm". */
  label: string;
  /**
   * What is measured, for screen readers ("Height"). The line is announced as "Height: 180 mm".
   * Without it the line is decorative and hidden from assistive technology.
   */
  description?: string;
  orientation?: "horizontal" | "vertical";
  tone?: "muted" | "accent";
  reveal?: DrawReveal;
  /** Milliseconds before the line draws, to sequence several dimensions. */
  delay?: number;
  /** Size and placement: the line fills its box along its orientation. */
  className?: string;
}

/** A space a line never breaks at (U+00A0). */
const NO_BREAK_SPACE = "\u00A0";

/**
 * The spaces a measurement never breaks at: between a figure and its unit ("230 mm"), around a times
 * sign ("280 × 175") and after the word or colon that qualifies a figure ("Large 240", "in: 280", "Ø 96").
 */
const FIGURE_JOINS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(\d)\s+(mm|cm|m|in)\b/g, `$1${NO_BREAK_SPACE}$2`],
  [/\s+×/g, `${NO_BREAK_SPACE}×`],
  [/×\s+/g, `×${NO_BREAK_SPACE}`],
  [/([A-Za-zØ:])\s+(\d)/g, `$1${NO_BREAK_SPACE}$2`],
];

/** A label that wraps only between whole figures: "280 × 175 × 230 mm" stays on one line. */
function keepFiguresTogether(label: string): string {
  return FIGURE_JOINS.reduce((text, [pattern, join]) => text.replace(pattern, join), label);
}

/**
 * A dimension line from a technical drawing: end ticks, a hairline in two halves and a centred mono
 * measurement. It draws outward from the label when reached or on load. Use it for real dimensions
 * only (product size, driver diameter), never as decoration around arbitrary content.
 *
 * A long horizontal measurement ("5.25 in: 280 × 175 × 230 mm; 6.5 in: …") wraps in balanced,
 * centred lines and leaves the rules part of the width; a short one never wraps, even on a line
 * shorter than itself (a scale line of 65 mm keeps "65 mm" whole).
 */
export function DimensionLine({
  label,
  description,
  orientation = "horizontal",
  tone = "muted",
  reveal = "scroll",
  delay = 0,
  className,
}: DimensionLineProps) {
  const ref = useRef<HTMLDivElement>(null);
  useReveal(ref, { attribute: "data-dimension", isEnabled: reveal === "scroll" });
  const isVertical = orientation === "vertical";
  const tick = cn("dimension-tick shrink-0 bg-current", isVertical ? "h-px w-3" : "h-3 w-px");
  const rule = cn("dimension-rule flex-1 bg-current", isVertical ? "w-px" : "h-px");

  return (
    <div
      ref={ref}
      data-dimension={reveal === "load" ? "load" : undefined}
      data-orientation={orientation}
      role={description ? "img" : undefined}
      aria-label={description ? `${description}: ${label}` : undefined}
      aria-hidden={description ? undefined : true}
      className={cn(
        "flex items-center",
        isVertical ? "h-full flex-col" : "w-full",
        tone === "accent" ? "text-accent-line" : "text-fg-muted",
        className,
      )}
      style={delay > 0 ? cssVars({ "--reveal-delay": `${delay}ms` }) : undefined}
    >
      <span className={tick} />
      <span className={cn(rule, isVertical ? "origin-bottom" : "origin-right")} />
      {/* min-content beats the max width, so the label only narrows down to its longest whole figure. */}
      <span
        className={cn(
          "dimension-label type-label text-fg-muted",
          isVertical
            ? "shrink-0 rotate-180 py-2 [writing-mode:vertical-rl]"
            : "max-w-[78%] min-w-min px-2 text-center text-balance",
        )}
      >
        {keepFiguresTogether(label)}
      </span>
      <span className={cn(rule, isVertical ? "origin-top" : "origin-left")} />
      <span className={tick} />
    </div>
  );
}
