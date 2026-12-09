"use client";

import { useEffect, useRef } from "react";

import type { MegaMenuId } from "@/config/navigation";

import { MENU_HOVER_CLOSE_MS, MENU_HOVER_OPEN_MS } from "./header-styles";
import { useShellStore } from "./shell-store";

export function menuTriggerId(id: MegaMenuId): string {
  return `nav-trigger-${id}`;
}

export function menuPanelId(id: MegaMenuId): string {
  return `nav-panel-${id}`;
}

/** Focus the first link of an open panel (keyboard opening with ArrowDown). */
export function focusFirstPanelLink(id: MegaMenuId): void {
  window.requestAnimationFrame(() => {
    document.getElementById(menuPanelId(id))?.querySelector<HTMLElement>("a[href]")?.focus();
  });
}

/**
 * Hover intent, Escape and outside presses for the header's mega menu. Returns the handlers the
 * header root and the triggers attach. Timers live in refs so a quick pass over the nav opens nothing.
 */
export function useMegaMenu(headerRef: React.RefObject<HTMLElement | null>) {
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const openMenu = useShellStore((state) => state.openMenu);

  useEffect(() => {
    if (!openMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      useShellStore.getState().closeMenu();
      document.getElementById(menuTriggerId(openMenu))?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && headerRef.current?.contains(event.target)) return;
      useShellStore.getState().closeMenu();
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [openMenu, headerRef]);

  useEffect(
    () => () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    },
    [],
  );

  const hoverOpen = (id: MegaMenuId) => {
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(openTimer.current);
    const delay = useShellStore.getState().openMenu ? 0 : MENU_HOVER_OPEN_MS;
    openTimer.current = window.setTimeout(() => useShellStore.getState().openMenuPanel(id, "hover"), delay);
  };

  const cancelHoverOpen = () => window.clearTimeout(openTimer.current);

  const keepOpen = () => window.clearTimeout(closeTimer.current);

  const hoverClose = () => {
    window.clearTimeout(openTimer.current);
    if (useShellStore.getState().openedBy !== "hover") return;
    closeTimer.current = window.setTimeout(() => useShellStore.getState().closeMenu(), MENU_HOVER_CLOSE_MS);
  };

  return { hoverOpen, cancelHoverOpen, keepOpen, hoverClose };
}
