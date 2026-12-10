"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

import { DURATION, EASE } from "@/components/motion/tokens";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

/** Default transition for every `motion` component: the system's slow duration on the out curve. */
const DEFAULT_TRANSITION = { duration: DURATION.slow, ease: EASE.out };

/**
 * Motion defaults for components animated with `motion/react`. `reducedMotion="user"` turns their
 * transform and layout animations off when the visitor prefers reduced motion; opacity still fades.
 * A store whose appearance reduces effects switches them off for everyone ("always").
 */
export function MotionPreferences({ children }: { children: ReactNode }) {
  const isReduced = useReducedMotion();
  return (
    <MotionConfig reducedMotion={isReduced ? "always" : "user"} transition={DEFAULT_TRANSITION}>
      {children}
    </MotionConfig>
  );
}
