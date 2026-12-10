"use client";

import { useSyncExternalStore } from "react";

import { isStoreMotionReduced, MOTION_ATTRIBUTE } from "@/components/motion/tokens";
import { useMediaQuery } from "@/hooks/use-media-query";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeToStoreMotion(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: [MOTION_ATTRIBUTE] });
  return () => observer.disconnect();
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * True when the visitor asked the operating system for reduced motion, or when the store's saved
 * appearance reduces effects for everyone (`data-motion="reduced"` on <html>).
 *
 * Returns `false` on the server and while hydrating (see `useMediaQuery`), so never use it to
 * decide whether content is rendered: use it to choose between an animated and a resting state.
 */
export function useReducedMotion(): boolean {
  const prefersReduced = useMediaQuery(REDUCED_MOTION_QUERY);
  const isStoreReduced = useSyncExternalStore(subscribeToStoreMotion, isStoreMotionReduced, getServerSnapshot);
  return prefersReduced || isStoreReduced;
}
