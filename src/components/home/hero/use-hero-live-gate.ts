"use client";

import { useEffect, useState } from "react";

import { isLowPowerDevice, isSaveDataOn } from "@/components/three/canvas/capabilities";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

/**
 * The one switch of the live hero. With it off the hero keeps its stills and the 3D bundle is
 * never requested.
 */
export const IS_LIVE_HERO_ENABLED = true;

/** A mouse or trackpad, or a screen of tablet width and up. Phones keep the still. */
const CAPABLE_QUERY = "(hover: hover), (min-width: 48rem)";
/** Longest wait for an idle moment once the page has loaded. */
const IDLE_TIMEOUT_MS = 2500;
/** Browsers without requestIdleCallback wait this long after load instead. */
const IDLE_FALLBACK_MS = 300;

/** Runs `callback` at the first idle moment after the page has loaded; returns a cancel function. */
function whenPageIdle(callback: () => void): () => void {
  const host: Window = window;
  let idleHandle: number | null = null;
  let timer: number | null = null;
  const schedule = () => {
    if (typeof host.requestIdleCallback === "function") idleHandle = host.requestIdleCallback(callback, { timeout: IDLE_TIMEOUT_MS });
    else timer = host.setTimeout(callback, IDLE_FALLBACK_MS);
  };
  if (document.readyState === "complete") schedule();
  else host.addEventListener("load", schedule, { once: true });
  return () => {
    host.removeEventListener("load", schedule);
    if (idleHandle !== null) host.cancelIdleCallback(idleHandle);
    if (timer !== null) host.clearTimeout(timer);
  };
}

/**
 * Whether the hero may start its live view: the cheap checks first (a capable pointer or screen,
 * no reduced-motion preference, no Save-Data, not a low-power device), then an idle moment after
 * load, so the stills paint and the page settles before any 3D code is fetched. The WebGL probe and
 * the canvas budget come after this, in the live layer.
 */
export function useHeroLiveGate(hasModel: boolean): boolean {
  const isCapable = useMediaQuery(CAPABLE_QUERY);
  const isReducedMotion = useReducedMotion();
  const [isIdle, setIsIdle] = useState(false);
  const wantsLive = IS_LIVE_HERO_ENABLED && hasModel && isCapable && !isReducedMotion;

  useEffect(() => {
    if (!wantsLive || isIdle || isSaveDataOn() || isLowPowerDevice()) return;
    return whenPageIdle(() => setIsIdle(true));
  }, [wantsLive, isIdle]);

  return wantsLive && isIdle;
}
