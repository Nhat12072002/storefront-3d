"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { useCartStore } from "@/stores/cart-store";
import { useUiStore } from "@/stores/ui-store";

import { useShellStore } from "./shell-store";

/**
 * Closes every overlay when the route changes and records the path for the header. Routes stay
 * mounted in <Activity> after navigation, so an open menu or drawer would otherwise survive the
 * jump. usePathname above dynamic routes needs <Suspense>: the layout renders this inside one.
 *
 * The first run only records the path. That <Suspense> can resolve after the header has hydrated,
 * so a shopper may already have opened the search or a menu: closing everything then would undo
 * their click. Later runs, a new path or the route group shown again after <Activity> hid it,
 * still close everything.
 */
export function RouteChangeEffects() {
  const pathname = usePathname();
  const hasRun = useRef(false);

  useEffect(() => {
    if (hasRun.current) {
      useUiStore.getState().closeAll();
      useCartStore.getState().closeDrawer();
      useShellStore.getState().closeMenu();
    }
    hasRun.current = true;
    useShellStore.getState().setPathname(pathname);
  }, [pathname]);

  return null;
}
