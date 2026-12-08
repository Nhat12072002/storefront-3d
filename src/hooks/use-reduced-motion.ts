"use client";

import { useMediaQuery } from "@/hooks/use-media-query";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * True when the visitor asked the operating system for reduced motion.
 *
 * Returns `false` on the server and while hydrating (see `useMediaQuery`), so never use it to
 * decide whether content is rendered: use it to choose between an animated and a resting state.
 */
export function useReducedMotion(): boolean {
  return useMediaQuery(REDUCED_MOTION_QUERY);
}
