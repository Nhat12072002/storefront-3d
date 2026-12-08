"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";

import { clamp } from "@/lib/utils";

export interface ScrollProgressFrame {
  /** 0 when the element's top meets the bottom of the viewport, 1 when its bottom meets the top. */
  progress: number;
  /** The element's box in viewport coordinates for this frame. */
  rect: DOMRect;
  viewportHeight: number;
}

export interface UseScrollProgressOptions {
  /** Set to false to stop listening (reduced motion, small screens). Defaults to true. */
  isEnabled?: boolean;
  /** How far outside the viewport the element still receives frames. */
  rootMargin?: string;
}

const DEFAULT_ROOT_MARGIN = "25% 0px";

/**
 * Calls `onFrame` at most once per animation frame while the element is near the viewport and the
 * page scrolls or resizes. The page scrolls natively: nothing is pinned, captured or smoothed.
 *
 * This is the engine of the scroll-linked motion primitives. Write styles from `onFrame` directly
 * (transform, opacity, clip-path, custom properties); do not set React state per frame.
 */
export function useScrollProgress<T extends Element>(
  ref: RefObject<T | null>,
  onFrame: (frame: ScrollProgressFrame) => void,
  options: UseScrollProgressOptions = {},
): void {
  const { isEnabled = true, rootMargin = DEFAULT_ROOT_MARGIN } = options;
  const emitFrame = useEffectEvent(onFrame);

  useEffect(() => {
    const element = ref.current;
    if (!element || !isEnabled) return;

    let frameId = 0;
    // Listening starts at once, so an observer that never reports cannot freeze the element in its first state.
    let isNearViewport = true;

    const measure = () => {
      frameId = 0;
      if (!isNearViewport) return;
      const rect = element.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const progress = clamp((viewportHeight - rect.top) / (viewportHeight + rect.height), 0, 1);
      emitFrame({ progress, rect, viewportHeight });
    };

    const schedule = () => {
      if (frameId === 0) frameId = requestAnimationFrame(measure);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        isNearViewport = entry ? entry.isIntersecting : true;
        if (isNearViewport) schedule();
      },
      { rootMargin },
    );

    observer.observe(element);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frameId !== 0) cancelAnimationFrame(frameId);
    };
  }, [ref, isEnabled, rootMargin]);
}
