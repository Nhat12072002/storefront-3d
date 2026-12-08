"use client";

import { create } from "zustand";

import type { CartDTO } from "@/types/cart";

/**
 * Client mirror of the server cart. The server (DB + cookie) is the source of truth:
 * every cart Server Action returns the updated CartDTO and the caller passes it to `setCart`.
 * Hydrated once per page load by <CartHydrator> (rendered inside <Suspense> in the store layout).
 */
interface CartState {
  /** null until the first server snapshot arrives. */
  cart: CartDTO | null;
  isDrawerOpen: boolean;
  /** Line that was just added, so the drawer can highlight it. */
  lastAddedLineId: string | null;
  setCart: (cart: CartDTO) => void;
  openDrawer: (lastAddedLineId?: string | null) => void;
  closeDrawer: () => void;
}

export const useCartStore = create<CartState>((set) => ({
  cart: null,
  isDrawerOpen: false,
  lastAddedLineId: null,
  setCart: (cart) => set({ cart }),
  openDrawer: (lastAddedLineId = null) => set({ isDrawerOpen: true, lastAddedLineId }),
  closeDrawer: () => set({ isDrawerOpen: false, lastAddedLineId: null }),
}));

/** Total units in the cart (0 while not hydrated). */
export const selectCartItemCount = (state: CartState): number => state.cart?.totals.itemCount ?? 0;
export const selectIsCartHydrated = (state: CartState): boolean => state.cart !== null;
