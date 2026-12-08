"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";

import { REVEAL_PENDING, REVEAL_SHOWN, canDeferReveal, observeFirstEntry } from "@/components/motion/reveal-observer";
import { loadSplitText, playLineReveal } from "@/components/motion/split-lines";

type SplitRevealElement = "h1" | "h2" | "h3" | "h4" | "p" | "blockquote";

const ATTRIBUTE = "data-split-reveal";

export interface SplitRevealProps {
  as?: SplitRevealElement;
  /** Text and inline elements only: the lines are measured from the rendered text. */
  children: ReactNode;
  /** Seconds before the first line rises once the heading is reached. */
  delay?: number;
  id?: string;
  className?: string;
}

/**
 * Masked line reveal for headings and pull quotes further down the page. The text is split into
 * its real rendered lines (GSAP SplitText, after the fonts load) and each line rises out of a mask
 * when the element scrolls into view; the original markup returns when the animation ends.
 *
 * Only an element below the viewport at mount is hidden, and it is shown again if the libraries fail
 * to load. Screen readers get the whole text (`aria: "auto"`). Above the fold, use LineReveal.
 */
export function SplitReveal({ as: Tag = "h2", children, delay = 0, id, className }: SplitRevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  // A callback ref, because the element type changes with `as`.
  const setRef = useCallback((node: HTMLElement | null) => {
    ref.current = node;
  }, []);

  useEffect(() => {
    const element = ref.current;
    if (!element || !canDeferReveal(element)) return;

    element.setAttribute(ATTRIBUTE, REVEAL_PENDING);
    const show = () => element.setAttribute(ATTRIBUTE, REVEAL_SHOWN);
    // Start downloading now so the split is ready by the time the heading is reached.
    const libraries = loadSplitText();
    libraries.catch(() => undefined);
    let stopAnimation: (() => void) | null = null;
    let isCancelled = false;

    const stopObserving = observeFirstEntry(element, () => {
      playLineReveal(element, libraries, { delay, onReady: show })
        .then((stop) => {
          if (isCancelled) stop();
          else stopAnimation = stop;
        })
        .catch((error: unknown) => {
          show();
          console.error("SplitReveal: the line animation could not start; the text is shown as is.", error);
        });
    });

    return () => {
      isCancelled = true;
      stopObserving();
      stopAnimation?.();
      element.removeAttribute(ATTRIBUTE);
    };
  }, [delay]);

  return (
    <Tag ref={setRef} id={id} className={className}>
      {children}
    </Tag>
  );
}
