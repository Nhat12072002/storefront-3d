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

/**
 * A dimension line from a technical drawing: end ticks, a hairline in two halves and a centred mono
 * measurement. It draws outward from the label when reached or on load. Use it for real dimensions
 * only (product size, driver diameter), never as decoration around arbitrary content.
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
      <span
        className={cn(
          "dimension-label type-label shrink-0 text-fg-muted",
          isVertical ? "rotate-180 py-2 [writing-mode:vertical-rl]" : "px-2",
        )}
      >
        {label}
      </span>
      <span className={cn(rule, isVertical ? "origin-top" : "origin-left")} />
      <span className={tick} />
    </div>
  );
}
