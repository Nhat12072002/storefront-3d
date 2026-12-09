"use client";

import { useRef } from "react";

import { useReveal } from "@/components/motion/use-reveal";
import { cn, cssVars } from "@/lib/utils";

/** Default leader length; a responsive pair, so it is replaced whole rather than merged. */
const DEFAULT_LEADER_CLASSES = "w-10 md:w-16";

/** How a drawing element appears: when scrolled to, on page load (CSS only), or not at all. */
export type DrawReveal = "scroll" | "load" | "none";

export interface AnnotationProps {
  /** A few words in sentence case: "40 mm beryllium drivers". */
  label: string;
  /** A second, quieter line: a figure or a short qualifier. */
  detail?: string;
  /** Side of the dot the label sits on. */
  side?: "right" | "left";
  /**
   * Position of the dot over its positioned parent, in percent. With both set the annotation is
   * absolutely positioned so the dot's centre lands on that point; without them it flows inline.
   */
  x?: number;
  y?: number;
  reveal?: DrawReveal;
  /** Milliseconds before the dot appears, to sequence several annotations. */
  delay?: number;
  /**
   * Leader length, replacing the default (2.5rem, 4rem from md). Container units (`w-[12cqw]` with
   * `@container` on the picture) keep a label clear of the drawing at every width.
   */
  leaderClassName?: string;
  /** Sets the label on a small plate of the current ground, so it reads over a dark part of a picture. */
  isLabelBoxed?: boolean;
  className?: string;
}

/**
 * A callout from a technical drawing: a blueprint dot on the point of interest, a hairline leader
 * and a mono label. It draws in order (dot, leader, label) when it is reached or on load. The dot
 * and leader are decorative; the label is read as text.
 */
export function Annotation({
  label,
  detail,
  side = "right",
  x,
  y,
  reveal = "scroll",
  delay = 0,
  leaderClassName,
  isLabelBoxed = false,
  className,
}: AnnotationProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useReveal(ref, { attribute: "data-annotation", isEnabled: reveal === "scroll" });
  const isPositioned = x !== undefined && y !== undefined;
  const isLeft = side === "left";

  return (
    <span
      ref={ref}
      data-annotation={reveal === "load" ? "load" : undefined}
      className={cn(
        "pointer-events-none inline-flex items-center text-fg",
        isLeft && "flex-row-reverse",
        isPositioned && "absolute -translate-y-1/2",
        isPositioned && (isLeft ? "-translate-x-[calc(100%-5px)]" : "-translate-x-[5px]"),
        className,
      )}
      style={{
        ...(isPositioned ? { left: `${x}%`, top: `${y}%` } : undefined),
        ...(delay > 0 ? cssVars({ "--reveal-delay": `${delay}ms` }) : undefined),
      }}
    >
      <span aria-hidden="true" className="annotation-dot relative size-2.5 shrink-0 rounded-full border border-accent-line bg-ground">
        <span className="absolute inset-0.5 rounded-full bg-accent-line" />
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "annotation-leader h-px shrink-0 bg-accent-line",
          isLeft ? "origin-right" : "origin-left",
          leaderClassName ?? DEFAULT_LEADER_CLASSES,
        )}
      />
      <span
        className={cn(
          "annotation-label flex flex-col whitespace-nowrap",
          isLeft && "text-right",
          isLabelBoxed ? "bg-ground px-2.5 py-1.5" : isLeft ? "pr-2" : "pl-2",
        )}
      >
        <span className="type-label">{label}</span>
        {detail ? <span className="type-label text-fg-muted">{detail}</span> : null}
      </span>
    </span>
  );
}
