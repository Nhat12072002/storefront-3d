"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

interface OverflowEdges {
  /** Content is hidden past the left edge. */
  isCutStart: boolean;
  /** Content is hidden past the right edge. */
  isCutEnd: boolean;
}

const NO_OVERFLOW: OverflowEdges = { isCutStart: false, isCutEnd: false };

/** Sub-pixel scroll positions count as the edge. */
const EDGE_TOLERANCE_PX = 1;

function readEdges(element: HTMLElement): OverflowEdges {
  const hidden = element.scrollWidth - element.clientWidth;
  if (hidden <= EDGE_TOLERANCE_PX) return NO_OVERFLOW;
  return {
    isCutStart: element.scrollLeft > EDGE_TOLERANCE_PX,
    isCutEnd: element.scrollLeft < hidden - EDGE_TOLERANCE_PX,
  };
}

function sameEdges(a: OverflowEdges, b: OverflowEdges): boolean {
  return a.isCutStart === b.isCutStart && a.isCutEnd === b.isCutEnd;
}

/** The cue on a cut edge: a strong rule where the content breaks off, and a short fade into the ground. */
const EDGE_CLASSES =
  "pointer-events-none absolute inset-y-0 z-raised w-6 from-ground to-transparent opacity-0 transition-opacity duration-base data-visible:opacity-100";

export interface ScrollFrameProps {
  /** Names the scrolling region for keyboard and screen-reader users (the table's caption). */
  label: string;
  className?: string;
  children: ReactNode;
}

/**
 * Lets wide content (a table on a phone) scroll sideways inside its own frame instead of the page.
 * While content is cut off, the cut edge shows a strong rule and a short fade, and the frame
 * becomes a named, focusable region so the keyboard can scroll it too. Without JavaScript it still
 * scrolls; only the cue is missing.
 */
export function ScrollFrame({ label, className, children }: ScrollFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<OverflowEdges>(NO_OVERFLOW);
  const isScrollable = edges.isCutStart || edges.isCutEnd;

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const update = () => {
      const next = readEdges(frame);
      setEdges((current) => (sameEdges(current, next) ? current : next));
    };
    // The observer reports once on observe(), which takes the first measurement.
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    if (frame.firstElementChild) observer.observe(frame.firstElementChild);
    frame.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      frame.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <div className={cn("relative", className)}>
      <div
        ref={frameRef}
        role={isScrollable ? "region" : undefined}
        aria-label={isScrollable ? label : undefined}
        tabIndex={isScrollable ? 0 : undefined}
        // `relative` makes the scroller the containing block of absolutely positioned descendants (the
        // visually hidden sort and cell text), so its overflow clips them instead of widening the page.
        className="relative overflow-x-auto overscroll-x-contain focus-visible:-outline-offset-2"
      >
        {children}
      </div>
      <span
        aria-hidden="true"
        data-visible={edges.isCutStart ? "" : undefined}
        className={cn(EDGE_CLASSES, "left-0 border-l border-line-strong bg-linear-to-r")}
      />
      <span
        aria-hidden="true"
        data-visible={edges.isCutEnd ? "" : undefined}
        className={cn(EDGE_CLASSES, "right-0 border-r border-line-strong bg-linear-to-l")}
      />
    </div>
  );
}
