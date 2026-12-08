"use server";

import { refresh } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import { toFieldErrors } from "@/lib/validation/address";
import { wishlistItemSchema, type WishlistItemInput } from "@/lib/validation/cart";
import { moveWishlistItemToCart, removeWishlistItem, toggleWishlistItem } from "@/server/wishlist";
import { fail, type ActionResult } from "@/types/action";
import type { WishlistDTO, WishlistMoveToCartDTO } from "@/types/cart";

/*
 * Wishlist actions for guests and signed-in customers. Each one validates its input, resolves the
 * visitor from the session, calls the wishlist service and re-renders the current route after a change.
 * Pass `result.data.productIds` to `useWishlistStore.setProductIds` (and `result.data.cart` of a move to
 * `useCartStore.setCart`).
 */
const INVALID_ITEM_MESSAGE = "Choose a product to save.";

/** Save the product (with its preferred colourway, optional), or remove it when it is already saved. */
export async function toggleWishlistAction(input: WishlistItemInput): Promise<ActionResult<WishlistDTO>> {
  const parsed = wishlistItemSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", INVALID_ITEM_MESSAGE, toFieldErrors(parsed.error));
  const result = await toggleWishlistItem(await getCurrentUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}

export async function removeWishlistItemAction(input: WishlistItemInput): Promise<ActionResult<WishlistDTO>> {
  const parsed = wishlistItemSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", INVALID_ITEM_MESSAGE, toFieldErrors(parsed.error));
  const result = await removeWishlistItem(await getCurrentUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}

/**
 * Add one unit of a saved product to the cart and take it off the wishlist. `variantId` picks the
 * option; without it the saved colourway or the product's only option is used. A product with sizes or
 * finishes to choose from answers VALIDATION with a field error under `variantId`.
 */
export async function moveWishlistItemToCartAction(
  input: WishlistItemInput,
): Promise<ActionResult<WishlistMoveToCartDTO>> {
  const parsed = wishlistItemSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", INVALID_ITEM_MESSAGE, toFieldErrors(parsed.error));
  const result = await moveWishlistItemToCart(await getCurrentUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}
