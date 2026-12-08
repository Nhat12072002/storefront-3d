import "server-only";

import { io } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getProductCardsByIds } from "@/server/catalog";
import type { SessionUser } from "@/types/account";
import type { WishlistDTO, WishlistItemDTO } from "@/types/cart";

import { findVisitorWishlist, type WishlistRef } from "./identity";

/**
 * Build the wishlist a shopper sees: newest first, with live product cards. Products that are no
 * longer published stay stored (they come back when the product is published again) but are not shown.
 */
export async function loadWishlist(wishlist: WishlistRef | null): Promise<WishlistDTO> {
  if (!wishlist) return { id: null, items: [], productIds: [] };
  const items = await db.wishlistItem.findMany({
    where: { wishlistId: wishlist.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, productId: true, variantId: true, createdAt: true },
  });
  const cards = new Map(
    (await getProductCardsByIds(items.map((item) => item.productId))).map((card) => [card.id, card]),
  );
  const visible = items.flatMap((item): WishlistItemDTO[] => {
    const product = cards.get(item.productId);
    if (!product) return [];
    return [{ id: item.id, product, variantId: item.variantId, addedAt: item.createdAt.toISOString() }];
  });
  return { id: wishlist.id, items: visible, productIds: visible.map((item) => item.product.id) };
}

/** The wishlist of the visitor `user` describes (a guest when null). */
export async function loadVisitorWishlist(user: SessionUser | null): Promise<WishlistDTO> {
  await io();
  return loadWishlist(await findVisitorWishlist(user));
}

/**
 * The visitor's wishlist: the account's when signed in, else the one in this browser's cookie.
 * An empty wishlist when there is none. Request-time, never `'use cache'`: render it inside `<Suspense>`.
 */
export async function getWishlist(): Promise<WishlistDTO> {
  await io();
  return loadVisitorWishlist(await getCurrentUser());
}
