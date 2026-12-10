"use client";

import { useSyncExternalStore } from "react";

import { EFFECTS_ATTRIBUTE, EFFECTS_STORAGE_KEY } from "./season-attributes";

/**
 * The visitor's switch for seasonal effects, remembered in localStorage across visits and kept in
 * step between tabs (the storage event). `data-effects="off"` on <html> mirrors it for CSS: the
 * store's inline script sets it before the first paint, so the switch never shows the wrong state.
 * Where storage is refused (some private modes) the switch still works for the page's life.
 */

const listeners = new Set<() => void>();
let unsaved: boolean | null = null;

function readStored(): boolean {
  try {
    return window.localStorage.getItem(EFFECTS_STORAGE_KEY) === "off";
  } catch {
    return unsaved ?? false;
  }
}

function mirror(off: boolean) {
  if (off) document.documentElement.setAttribute(EFFECTS_ATTRIBUTE, "off");
  else document.documentElement.removeAttribute(EFFECTS_ATTRIBUTE);
}

function notify() {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key !== EFFECTS_STORAGE_KEY && event.key !== null) return;
  mirror(readStored());
  notify();
}

function subscribe(onChange: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

const getServerSnapshot = () => false;

/** True while the visitor has switched effects off. False on the server and while hydrating. */
export function useEffectsOff(): boolean {
  return useSyncExternalStore(subscribe, readStored, getServerSnapshot);
}

export function setEffectsOff(off: boolean) {
  try {
    if (off) window.localStorage.setItem(EFFECTS_STORAGE_KEY, "off");
    else window.localStorage.removeItem(EFFECTS_STORAGE_KEY);
  } catch {
    unsaved = off;
  }
  mirror(off);
  notify();
}
