"use client";

import { create } from "zustand";

import type { MegaMenuId } from "@/config/navigation";

/** How a mega menu panel was opened: a hover-opened panel closes when the pointer leaves the header. */
export type MenuOpener = "hover" | "click" | "keyboard";

/**
 * State of the storefront shell that is local to src/components/layout: the open mega menu panel and
 * the current path (written by RouteChangeEffects, so the nav can mark the current section without
 * calling usePathname above every dynamic route).
 */
interface ShellState {
  openMenu: MegaMenuId | null;
  openedBy: MenuOpener | null;
  /** True while one panel replaces another: the content cross-fades instead of revealing again. */
  isSwitching: boolean;
  /** Menu pictures load after the first sign of intent (pointer or focus on the nav), not with every page. */
  hasMenuIntent: boolean;
  pathname: string | null;
  openMenuPanel: (id: MegaMenuId, openedBy: MenuOpener) => void;
  closeMenu: () => void;
  markMenuIntent: () => void;
  setPathname: (pathname: string) => void;
}

export const useShellStore = create<ShellState>((set, get) => ({
  openMenu: null,
  openedBy: null,
  isSwitching: false,
  hasMenuIntent: false,
  pathname: null,
  openMenuPanel: (id, openedBy) => {
    const current = get().openMenu;
    set({ openMenu: id, openedBy, isSwitching: current !== null && current !== id, hasMenuIntent: true });
  },
  closeMenu: () => set({ openMenu: null, openedBy: null, isSwitching: false }),
  markMenuIntent: () => {
    if (!get().hasMenuIntent) set({ hasMenuIntent: true });
  },
  setPathname: (pathname) => set({ pathname }),
}));
