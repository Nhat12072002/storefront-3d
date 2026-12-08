import "server-only";

import { io } from "next/cache";

import { ProductStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { toFieldErrors } from "@/lib/validation/address";
import { wishlistItemSchema, type WishlistItem, type WishlistItemInput } from "@/lib/validation/cart";
import { isUniqueConstraintViolation } from "@/server/cart";
import type { SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";
import type { WishlistDTO } from "@/types/cart";

import { ensureVisitorWishlist, findVisitorWishlist, type WishlistRef } from "./identity";
import { loadWishlist } from "./read";

/**
 * Wishlist changes. Each function takes the session user the calling Server Action resolved, only
 * touches that visitor's wishlist, and may set the wishlist cookie (Server Actions only).
 */
export const PRODUCT_UNAVAILABLE_MESSAGE = "This product is no longer available.";
const INVALID_ITEM_MESSAGE = "Choose a product to save.";
const REMOVED_FALLBACK_MESSAGE = "The product was removed from your wishlist.";

export type ParsedWishlistItem = { ok: true; item: WishlistItem } | { ok: false; failure: ReturnType<typeof fail> };

export function parseWishlistItem(input: WishlistItemInput): ParsedWishlistItem {
  const parsed = wishlistItemSchema.safeParse(input);
  return parsed.success
    ? { ok: true, item: parsed.data }
    : { ok: false, failure: fail("VALIDATION", INVALID_ITEM_MESSAGE, toFieldErrors(parsed.error)) };
}

/** A published product, provided the preferred variant (when given) belongs to it. */
function findSavableProduct(item: WishlistItem): Promise<{ id: string; name: string } | null> {
  return db.product.findFirst({
    where: {
      id: item.productId,
      status: ProductStatus.ACTIVE,
      variants: item.variantId ? { some: { id: item.variantId } } : { some: {} },
    },
    select: { id: true, name: true },
  });
}

async function saveItem(user: SessionUser | null, item: WishlistItem): Promise<ActionResult<WishlistDTO>> {
  const product = await findSavableProduct(item);
  if (!product) return fail("NOT_FOUND", PRODUCT_UNAVAILABLE_MESSAGE);
  const wishlist = await ensureVisitorWishlist(user);
  try {
    await db.wishlistItem.create({
      data: { wishlistId: wishlist.id, productId: product.id, variantId: item.variantId },
    });
  } catch (error) {
    // A double click saved it a moment ago: the end state is the one the shopper asked for.
    if (!isUniqueConstraintViolation(error)) throw error;
  }
  return ok(await loadWishlist(wishlist), `${product.name} is saved to your wishlist.`);
}

/** The saved item for a product, with the product name for messages; null when it is not saved. */
export function findSavedItem(wishlist: WishlistRef, productId: string) {
  return db.wishlistItem.findUnique({
    where: { wishlistId_productId: { wishlistId: wishlist.id, productId } },
    select: { id: true, variantId: true, product: { select: { name: true } } },
  });
}

/** Save the product, or remove it when it is already saved. */
export async function toggleWishlistItem(
  user: SessionUser | null,
  input: WishlistItemInput,
): Promise<ActionResult<WishlistDTO>> {
  const parsed = parseWishlistItem(input);
  if (!parsed.ok) return parsed.failure;
  await io();

  const wishlist = await findVisitorWishlist(user);
  const saved = wishlist ? await findSavedItem(wishlist, parsed.item.productId) : null;
  if (!wishlist || !saved) return saveItem(user, parsed.item);
  await db.wishlistItem.deleteMany({ where: { id: saved.id, wishlistId: wishlist.id } });
  return ok(await loadWishlist(wishlist), `${saved.product.name} was removed from your wishlist.`);
}

/** Remove the product. Removing a product that is not saved is not an error. */
export async function removeWishlistItem(
  user: SessionUser | null,
  input: WishlistItemInput,
): Promise<ActionResult<WishlistDTO>> {
  const parsed = parseWishlistItem(input);
  if (!parsed.ok) return parsed.failure;
  await io();

  const wishlist = await findVisitorWishlist(user);
  const saved = wishlist ? await findSavedItem(wishlist, parsed.item.productId) : null;
  if (wishlist && saved) await db.wishlistItem.deleteMany({ where: { id: saved.id, wishlistId: wishlist.id } });
  const message = saved ? `${saved.product.name} was removed from your wishlist.` : REMOVED_FALLBACK_MESSAGE;
  return ok(await loadWishlist(wishlist), message);
}
