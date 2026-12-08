"use client";

import { create } from "zustand";

/**
 * Client mirror of which products are saved. The server wishlist (DB + cookie) is the source of truth;
 * wishlist Server Actions return the new id list and callers pass it to `setProductIds`.
 * `toggleOptimistic` gives instant feedback and returns a rollback for failed requests.
 */
interface WishlistState {
  /** null until the first server snapshot arrives. */
  productIds: string[] | null;
  setProductIds: (productIds: string[]) => void;
  toggleOptimistic: (productId: string) => () => void;
}

export const useWishlistStore = create<WishlistState>((set, get) => ({
  productIds: null,
  setProductIds: (productIds) => set({ productIds }),
  toggleOptimistic: (productId) => {
    const previous = get().productIds;
    const current = previous ?? [];
    const next = current.includes(productId)
      ? current.filter((id) => id !== productId)
      : [...current, productId];
    set({ productIds: next });
    return () => set({ productIds: previous });
  },
}));

export const selectWishlistCount = (state: WishlistState): number => state.productIds?.length ?? 0;
export const selectIsSaved =
  (productId: string) =>
  (state: WishlistState): boolean =>
    state.productIds?.includes(productId) ?? false;
