"use client";

import { useEffect, useRef } from "react";

import { useStaticMotion } from "@/components/motion/use-static-motion";
import { useScrollProgress, type ScrollProgressFrame } from "@/hooks/use-scroll-progress";
import { clamp, cn } from "@/lib/utils";

/** Drawing starts when the line's start passes 90% of the viewport height... */
const START_AT_VIEWPORT = 0.9;
/** ...and is complete when its end reaches the middle of the viewport. */
const END_AT_VIEWPORT = 0.5;
/** The receiver takes the colour at 98% and gives it back below 90%, so it never flickers. */
const INK_AT = 0.98;
const UNINK_BELOW = 0.9;
const RECEIVER_SELECTOR = "[data-line-receiver]";
const INKED_ATTRIBUTE = "data-inked";

export interface DrawLineProps {
  orientation?: "vertical" | "horizontal";
  /**
   * Id of the element that takes the blueprint colour when the line arrives. Defaults to the next
   * sibling if it is (or contains) a `[data-line-receiver]`, such as a SectionLabel.
   */
  receiverId?: string;
  /** Size and placement: a height for vertical lines (`h-24 md:h-40`), a width for horizontal ones. */
  className?: string;
}

function findReceiver(line: HTMLElement, receiverId: string | undefined): HTMLElement | null {
  if (receiverId) return document.getElementById(receiverId);
  const next = line.nextElementSibling;
  if (!(next instanceof HTMLElement)) return null;
  return next.matches(RECEIVER_SELECTOR) ? next : next.querySelector<HTMLElement>(RECEIVER_SELECTOR);
}

function drawProgress({ rect, viewportHeight }: ScrollProgressFrame, isVertical: boolean): number {
  const start = viewportHeight * START_AT_VIEWPORT;
  const end = viewportHeight * END_AT_VIEWPORT;
  const length = isVertical ? rect.height : 0;
  return clamp((start - rect.top) / (length + start - end), 0, 1);
}

function setInked(receiver: HTMLElement | null, progress: number): void {
  if (!receiver) return;
  if (progress >= INK_AT) receiver.setAttribute(INKED_ATTRIBUTE, "");
  else if (progress < UNINK_BELOW) receiver.removeAttribute(INKED_ATTRIBUTE);
}

/**
 * Signature moment 2, "the line carries the colour": a hairline that draws itself in blueprint as
 * the page scrolls and hands its colour to the next section label when it arrives. Decorative and
 * hidden from assistive technology. Reduced motion and automated browsers show it fully drawn with
 * the label inked; with scripting off it is drawn too (globals.css).
 */
export function DrawLine({ orientation = "vertical", receiverId, className }: DrawLineProps) {
  const ref = useRef<HTMLDivElement>(null);
  const receiverRef = useRef<HTMLElement | null>(null);
  const isStatic = useStaticMotion();
  const isVertical = orientation === "vertical";

  useScrollProgress(
    ref,
    (frame) => {
      const element = ref.current;
      if (!element) return;
      const progress = drawProgress(frame, isVertical);
      element.style.setProperty("--draw", progress.toFixed(4));
      receiverRef.current ??= findReceiver(element, receiverId);
      setInked(receiverRef.current, progress);
    },
    { isEnabled: !isStatic },
  );

  useEffect(() => {
    const element = ref.current;
    if (!element || !isStatic) return;
    element.style.setProperty("--draw", "1");
    setInked(findReceiver(element, receiverId), 1);
  }, [isStatic, receiverId]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-draw-line=""
      className={cn("relative shrink-0", isVertical ? "w-px" : "h-px w-full", className)}
    >
      <span className="absolute inset-0 bg-line" />
      <span
        className={cn(
          "absolute inset-0 bg-accent-line",
          isVertical ? "origin-top [scale:1_var(--draw,0)]" : "origin-left [scale:var(--draw,0)_1]",
        )}
      />
      <span
        className={cn(
          "absolute size-[5px] rounded-full bg-accent-line",
          isVertical
            ? "left-1/2 -translate-1/2 [top:calc(var(--draw,0)*100%)]"
            : "top-1/2 -translate-1/2 [left:calc(var(--draw,0)*100%)]",
        )}
      />
    </div>
  );
}
