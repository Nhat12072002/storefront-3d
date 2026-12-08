"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * Where a stage is relative to the viewport, from three IntersectionObservers:
 *
 * - near: within NEAR_MARGIN of the viewport. The canvas mounts here, early enough to be ready
 *   when it scrolls in.
 * - kept: within FAR_MARGIN. A mounted canvas stays mounted until the stage leaves this wider
 *   band, so scrolling back and forth around one edge does not rebuild it.
 * - visible: on screen. Only then does the canvas render frames; offscreen it is paused.
 */
const NEAR_MARGIN = "60% 0px";
const FAR_MARGIN = "180% 0px";

export interface StageVisibility {
  /** The stage should hold a live canvas (near, or still within the far band once mounted). */
  isNear: boolean;
  /** Any part of the stage is on screen. */
  isVisible: boolean;
}

function observe(element: Element, rootMargin: string, onChange: (isIntersecting: boolean) => void): IntersectionObserver {
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[entries.length - 1];
      if (entry) onChange(entry.isIntersecting);
    },
    { rootMargin },
  );
  observer.observe(element);
  return observer;
}

export function useStageVisibility(ref: RefObject<Element | null>): StageVisibility {
  const [state, setState] = useState<StageVisibility>({ isNear: false, isVisible: false });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observers = [
      observe(element, NEAR_MARGIN, (isIntersecting) => {
        if (isIntersecting) setState((current) => (current.isNear ? current : { ...current, isNear: true }));
      }),
      observe(element, FAR_MARGIN, (isIntersecting) => {
        if (!isIntersecting) setState((current) => (current.isNear ? { ...current, isNear: false } : current));
      }),
      observe(element, "0px", (isVisible) => {
        setState((current) => (current.isVisible === isVisible ? current : { ...current, isVisible }));
      }),
    ];
    return () => observers.forEach((observer) => observer.disconnect());
  }, [ref]);

  return state;
}
