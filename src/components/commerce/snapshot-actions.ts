"use server";

import { getCart } from "@/server/cart";
import { getWishlist } from "@/server/wishlist";
import type { CartDTO, WishlistDTO } from "@/types/cart";

/*
 * Read-only loaders for CartHydrator and WishlistHydrator.
 *
 * Why a "use server" module: the "@/components/commerce" barrel is imported by Client Components
 * too (cart drawer, product purchase panel). If the hydrators imported src/server/* directly, every
 * client importer of the barrel would pull Prisma and "server-only" into the browser graph and fail
 * the build. Behind this boundary the client graph only sees action references, while the
 * hydrators (Server Components) call the real functions during render.
 *
 * As public endpoints they only ever return the caller's own cart and wishlist (identity comes from
 * the session and visitor cookies inside the services), and they take no input.
 */

/** The visitor's cart, priced against live stock. Request-time: render the caller inside <Suspense>. */
export async function loadCartSnapshotAction(): Promise<CartDTO> {
  return getCart();
}

/** The visitor's wishlist. Request-time: render the caller inside <Suspense>. */
export async function loadWishlistSnapshotAction(): Promise<WishlistDTO> {
  return getWishlist();
}
