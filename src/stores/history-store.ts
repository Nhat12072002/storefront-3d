"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const MAX_RECENTLY_VIEWED = 12;
const MAX_RECENT_SEARCHES = 6;

/**
 * Per-browser history kept in localStorage: recently viewed products and recent searches.
 * `skipHydration` avoids a server/client markup mismatch — <StoreProviders> calls
 * `useHistoryStore.persist.rehydrate()` after mount, and consumers render nothing until `hasHydrated`.
 */
interface HistoryState {
  hasHydrated: boolean;
  /** Product slugs, most recent first. */
  recentlyViewed: string[];
  /** Search queries, most recent first. */
  recentSearches: string[];
  addRecentlyViewed: (productSlug: string) => void;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
}

function pushUnique(list: string[], value: string, max: number): string[] {
  return [value, ...list.filter((entry) => entry !== value)].slice(0, max);
}

export const useHistoryStore = create<HistoryState>()(
  persist(
    (set) => ({
      hasHydrated: false,
      recentlyViewed: [],
      recentSearches: [],
      addRecentlyViewed: (productSlug) =>
        set((state) => ({ recentlyViewed: pushUnique(state.recentlyViewed, productSlug, MAX_RECENTLY_VIEWED) })),
      addRecentSearch: (query) => {
        const normalized = query.trim();
        if (!normalized) return;
        set((state) => ({ recentSearches: pushUnique(state.recentSearches, normalized, MAX_RECENT_SEARCHES) }));
      },
      clearRecentSearches: () => set({ recentSearches: [] }),
    }),
    {
      name: "sotto-history",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({ recentlyViewed: state.recentlyViewed, recentSearches: state.recentSearches }),
      // Flip the flag through setState so subscribers re-render once localStorage has been read.
      onRehydrateStorage: () => () => {
        useHistoryStore.setState({ hasHydrated: true });
      },
    },
  ),
);
