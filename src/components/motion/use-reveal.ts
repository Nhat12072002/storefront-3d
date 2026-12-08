"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";

import { REVEAL_PENDING, REVEAL_SHOWN, canDeferReveal, observeFirstEntry } from "@/components/motion/reveal-observer";

export interface UseRevealOptions {
  /** The state attribute globals.css keys the hidden and shown styles on. */
  attribute?: `data-${string}`;
  /** Runs when the element enters the viewport, after the attribute switches to "shown". */
  onReveal?: (element: HTMLElement) => void;
  isEnabled?: boolean;
}

const DEFAULT_ATTRIBUTE = "data-reveal";

/**
 * Scroll reveal for one element. If the element is entirely below the viewport when it mounts, the
 * attribute is set to "pending" (hidden by CSS) and switched to "shown" the first time it scrolls
 * into view; the CSS transition does the rest. Otherwise nothing happens and the element stays
 * visible. See reveal-observer.ts for why this order keeps content safe.
 */
export function useReveal(ref: RefObject<HTMLElement | null>, options: UseRevealOptions = {}): void {
  const { attribute = DEFAULT_ATTRIBUTE, onReveal, isEnabled = true } = options;
  const handleReveal = useEffectEvent((element: HTMLElement) => onReveal?.(element));

  useEffect(() => {
    const element = ref.current;
    if (!element || !isEnabled || !canDeferReveal(element)) return;

    element.setAttribute(attribute, REVEAL_PENDING);
    const stopObserving = observeFirstEntry(element, () => {
      element.setAttribute(attribute, REVEAL_SHOWN);
      handleReveal(element);
    });

    return () => {
      stopObserving();
      element.removeAttribute(attribute);
    };
  }, [ref, attribute, isEnabled]);
}
