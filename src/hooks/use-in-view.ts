"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

export interface UseInViewOptions {
  /** Grows or shrinks the viewport box used for the test, in CSS margin syntax ("200px 0px"). */
  rootMargin?: string;
  /** Share of the element that must be visible, from 0 to 1. */
  threshold?: number;
  /** Stop observing after the first time the element is in view. */
  once?: boolean;
}

export interface UseInViewResult<T extends Element> {
  ref: RefObject<T | null>;
  isInView: boolean;
}

/**
 * Reports whether an element intersects the viewport.
 *
 * Attach `ref` to an element that is rendered on mount: the observer is created once per option
 * set and does not follow a ref that is attached later. `isInView` is `false` until the observer
 * has reported, so the element must be readable in that state.
 */
export function useInView<T extends Element>(options: UseInViewOptions = {}): UseInViewResult<T> {
  const { rootMargin = "0px", threshold = 0, once = false } = options;
  const ref = useRef<T | null>(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        if (entry.isIntersecting) {
          setIsInView(true);
          if (once) observer.disconnect();
          return;
        }
        if (!once) setIsInView(false);
      },
      { rootMargin, threshold },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [rootMargin, threshold, once]);

  return { ref, isInView };
}
