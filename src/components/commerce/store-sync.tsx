"use client";

import { useEffect } from "react";

import { useCartStore } from "@/stores/cart-store";
import { useWishlistStore } from "@/stores/wishlist-store";
import type { CartDTO } from "@/types/cart";

/**
 * Copies the server's cart into the client mirror. Rendered by CartHydrator; runs again whenever a
 * Server Action refreshes the route and the server sends a newer snapshot.
 */
export function CartStoreSync({ cart }: { cart: CartDTO }) {
  const setCart = useCartStore((state) => state.setCart);

  useEffect(() => {
    setCart(cart);
  }, [cart, setCart]);

  return null;
}

/** Copies the ids of the saved products into the wishlist mirror. Rendered by WishlistHydrator. */
export function WishlistStoreSync({ productIds }: { productIds: string[] }) {
  const setProductIds = useWishlistStore((state) => state.setProductIds);

  useEffect(() => {
    setProductIds(productIds);
  }, [productIds, setProductIds]);

  return null;
}
