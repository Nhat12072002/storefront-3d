"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { useCartStore } from "@/stores/cart-store";
import { useUiStore } from "@/stores/ui-store";

import { useShellStore } from "./shell-store";

/**
 * Closes every overlay when the route changes and records the path for the header. Routes stay
 * mounted in <Activity> after navigation, so an open menu or drawer would otherwise survive the
 * jump. usePathname above dynamic routes needs <Suspense>: the layout renders this inside one.
 */
export function RouteChangeEffects() {
  const pathname = usePathname();

  useEffect(() => {
    useUiStore.getState().closeAll();
    useCartStore.getState().closeDrawer();
    useShellStore.getState().closeMenu();
    useShellStore.getState().setPathname(pathname);
  }, [pathname]);

  return null;
}
