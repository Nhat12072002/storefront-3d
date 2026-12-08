"use client";

import { useSyncExternalStore } from "react";

import { isAutomatedBrowser } from "@/components/motion/tokens";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

// navigator.webdriver never changes during a page's life: nothing to subscribe to.
const subscribe = () => () => undefined;
const getServerSnapshot = () => false;

/**
 * True when scroll-driven motion should rest in its final state: the visitor prefers reduced motion,
 * or the page runs in an automated browser (screenshots, e2e). False on the server and during
 * hydration, so use it to choose a state, never to decide whether content renders.
 */
export function useStaticMotion(): boolean {
  const isReducedMotion = useReducedMotion();
  const isAutomated = useSyncExternalStore(subscribe, isAutomatedBrowser, getServerSnapshot);
  return isReducedMotion || isAutomated;
}
