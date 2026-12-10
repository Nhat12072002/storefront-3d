"use client";

import { useCallback, useRef, useState } from "react";

import { sameAppearance, type Appearance } from "@/domain/appearance";

/** Steps kept for undo: enough for a session of edits, small enough to forget. */
const HISTORY_LIMIT = 60;
/** Edits of one control closer together than this (dragging a slider, typing a hex) are one step. */
const COALESCE_MS = 700;

export type AppearanceUpdate = Appearance | ((current: Appearance) => Appearance);

/**
 * Change the working appearance. `source` names the control ("colors.ink"): consecutive changes
 * from the same control within a moment become one undo step.
 */
export type UpdateAppearance = (update: AppearanceUpdate, source: string) => void;

export interface AppearanceDraft {
  appearance: Appearance;
  update: UpdateAppearance;
  /** Replace the working appearance (a template, an import, a revert) as one undo step. */
  replace: (next: Appearance) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

interface HistoryState {
  past: Appearance[];
  present: Appearance;
  future: Appearance[];
}

/**
 * The editor's working copy of the appearance, with its own undo and redo. Nothing here is saved:
 * the store changes only when the save action runs. `initial` changes when the server answers a
 * save or a restore with a new saved appearance; the working copy then starts again from it.
 */
export function useAppearanceDraft(initial: Appearance): AppearanceDraft {
  const [history, setHistory] = useState<HistoryState>({ past: [], present: initial, future: [] });
  const [initialSeen, setInitialSeen] = useState(initial);
  const lastEdit = useRef<{ source: string; at: number } | null>(null);

  // A new saved appearance from the server: start over from it (React's derived-state reset).
  if (initial !== initialSeen) {
    setInitialSeen(initial);
    if (!sameAppearance(initial, initialSeen)) setHistory({ past: [], present: initial, future: [] });
  }

  const update = useCallback<UpdateAppearance>((change, source) => {
    const now = performance.now();
    const previous = lastEdit.current;
    const isSameGesture = previous !== null && previous.source === source && now - previous.at < COALESCE_MS;
    lastEdit.current = { source, at: now };
    setHistory((state) => {
      const next = typeof change === "function" ? change(state.present) : change;
      if (sameAppearance(next, state.present)) return state;
      const past = isSameGesture ? state.past : [...state.past, state.present].slice(-HISTORY_LIMIT);
      return { past, present: next, future: [] };
    });
  }, []);

  const replace = useCallback((next: Appearance) => {
    lastEdit.current = null;
    setHistory((state) =>
      sameAppearance(next, state.present)
        ? state
        : { past: [...state.past, state.present].slice(-HISTORY_LIMIT), present: next, future: [] },
    );
  }, []);

  const undo = useCallback(() => {
    lastEdit.current = null;
    setHistory((state) => {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future] };
    });
  }, []);

  const redo = useCallback(() => {
    lastEdit.current = null;
    setHistory((state) => {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { past: [...state.past, state.present], present: next, future: rest };
    });
  }, []);

  return {
    appearance: history.present,
    update,
    replace,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
