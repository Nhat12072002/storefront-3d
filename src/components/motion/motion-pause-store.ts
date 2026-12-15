"use client";

import { useSyncExternalStore } from "react";

/**
 * One "pause motion" choice for the whole visit. The hero's Pause motion button sets it, and every
 * piece of motion that starts on its own reads it: the One turn platter does not spin up and the
 * product viewer skips its intro swing. Motion the visitor starts (Turn once, the platter's speed
 * buttons) ignores it, because pressing play is a newer answer than an earlier pause.
 *
 * Kept in sessionStorage so it survives client navigation and reloads in the tab, and ends with
 * the visit. sessionStorage fires no event in the tab that writes it, so writers notify readers here.
 */
export const MOTION_PAUSED_STORAGE_KEY = "sotto:motion-paused";

const PAUSED_VALUE = "1";

const listeners = new Set<() => void>();

/** The choice made on this page when storage refused it (private modes, a full quota). */
let unsaved: boolean | null = null;

/** Whether motion is paused for this visit. Client only: call it in effects and handlers. */
export function readMotionPaused(): boolean {
  if (unsaved !== null) return unsaved;
  try {
    return window.sessionStorage.getItem(MOTION_PAUSED_STORAGE_KEY) === PAUSED_VALUE;
  } catch {
    return false;
  }
}

/**
 * Saves the visitor's choice and tells every reader. When the tab refuses storage the choice still
 * reaches the readers on this page, so the button never looks broken; it is only not remembered.
 */
export function writeMotionPaused(isPaused: boolean): void {
  try {
    if (isPaused) window.sessionStorage.setItem(MOTION_PAUSED_STORAGE_KEY, PAUSED_VALUE);
    else window.sessionStorage.removeItem(MOTION_PAUSED_STORAGE_KEY);
    unsaved = null;
  } catch {
    unsaved = isPaused;
  }
  for (const listener of listeners) listener();
}

export function subscribeMotionPaused(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

// Nothing is paused on the server or while hydrating: the first paint is the same for everyone.
const getServerSnapshot = () => false;

/** The visit's pause flag and its setter, like useState but shared by every reader in the tab. */
export function useMotionPaused(): [boolean, (isPaused: boolean) => void] {
  const isPaused = useSyncExternalStore(subscribeMotionPaused, readMotionPaused, getServerSnapshot);
  return [isPaused, writeMotionPaused];
}
