"use client";

import { create } from "zustand";

/**
 * Ephemeral UI state shared across the storefront shell.
 * Only one overlay is open at a time; opening one closes the others.
 */
interface UiState {
  isSearchOpen: boolean;
  isMobileNavOpen: boolean;
  /** Product slug shown in the quick-view dialog, or null when closed. */
  quickViewSlug: string | null;
  openSearch: () => void;
  closeSearch: () => void;
  openMobileNav: () => void;
  closeMobileNav: () => void;
  openQuickView: (productSlug: string) => void;
  closeQuickView: () => void;
  /** Close every overlay (call on route change). */
  closeAll: () => void;
}

const CLOSED = { isSearchOpen: false, isMobileNavOpen: false, quickViewSlug: null } as const;

export const useUiStore = create<UiState>((set) => ({
  ...CLOSED,
  openSearch: () => set({ ...CLOSED, isSearchOpen: true }),
  closeSearch: () => set({ isSearchOpen: false }),
  openMobileNav: () => set({ ...CLOSED, isMobileNavOpen: true }),
  closeMobileNav: () => set({ isMobileNavOpen: false }),
  openQuickView: (productSlug) => set({ ...CLOSED, quickViewSlug: productSlug }),
  closeQuickView: () => set({ quickViewSlug: null }),
  closeAll: () => set({ ...CLOSED }),
}));
