"use client";

import { useSyncExternalStore } from "react";

import { readStoreSeason, type StoreSeason } from "@/domain/seasons/store-season";

/**
 * An administrator's preview of a season, kept in sessionStorage: it lasts while the tab is open,
 * is seen in that tab only and never touches the server, so the store's cached pages stay as they
 * are. The admin's editor writes a season fitted to the saved appearance; the store reads it back
 * through readStoreSeason, which drops anything that is not a season (a value kept in the tab
 * could have been changed by hand).
 */
const PREVIEW_STORAGE_KEY = "sotto:season-preview";

const listeners = new Set<() => void>();
let cached: { raw: string | null; season: StoreSeason | null } = { raw: null, season: null };

function read(): StoreSeason | null {
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(PREVIEW_STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw !== cached.raw) {
    let season: StoreSeason | null = null;
    try {
      season = raw === null ? null : readStoreSeason(JSON.parse(raw));
    } catch {
      season = null;
    }
    cached = { raw, season: season ? { ...season, source: "preview" } : null };
  }
  return cached.season;
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function notify() {
  for (const listener of listeners) listener();
}

const getServerSnapshot = () => null;

/** The season being previewed in this tab, or null. Null on the server and while hydrating. */
export function useSeasonPreview(): StoreSeason | null {
  return useSyncExternalStore(subscribe, read, getServerSnapshot);
}

/** Shows `season` on the store in this tab until the preview ends. False when the tab refuses. */
export function startSeasonPreview(season: StoreSeason): boolean {
  try {
    window.sessionStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify({ ...season, source: "preview" }));
  } catch {
    return false;
  }
  notify();
  return true;
}

export function endSeasonPreview() {
  try {
    window.sessionStorage.removeItem(PREVIEW_STORAGE_KEY);
  } catch {
    // Nothing was kept.
  }
  notify();
}
