"use client";

import { useCallback, useRef, type ReactNode } from "react";

import { useReveal } from "@/components/motion/use-reveal";
import { cssVars } from "@/lib/utils";

type RevealElement = "div" | "section" | "article" | "aside" | "li" | "figure" | "header" | "footer" | "p";

/** Milliseconds between siblings revealed together: `delay={index * REVEAL_STAGGER_MS}`. */
export const REVEAL_STAGGER_MS = 70;

export interface RevealProps {
  as?: RevealElement;
  /** rise: fades in while rising 1.5rem (text, cards). fade: opacity only (large blocks). */
  variant?: "rise" | "fade";
  /** Milliseconds to wait once the element is reached, to stagger siblings. */
  delay?: number;
  id?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Fades an element in the first time it scrolls into view. Elements on screen at load, pages
 * without JavaScript and reduced-motion visitors see the content at once (see useReveal).
 * For hero copy use LineReveal; for headings further down the page use SplitReveal.
 */
export function Reveal({ as: Tag = "div", variant = "rise", delay = 0, id, className, children }: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  // A callback ref, because the element type changes with `as`.
  const setRef = useCallback((node: HTMLElement | null) => {
    ref.current = node;
  }, []);
  useReveal(ref);

  return (
    <Tag
      ref={setRef}
      id={id}
      data-reveal-variant={variant}
      className={className}
      style={delay > 0 ? cssVars({ "--reveal-delay": `${delay}ms` }) : undefined}
    >
      {children}
    </Tag>
  );
}
