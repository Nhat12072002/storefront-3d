import "server-only";

import { io } from "next/cache";

import { db } from "@/lib/db";
import type { WishlistItemInput } from "@/lib/validation/cart";
import { addCartLine } from "@/server/cart";
import { getProductCardsByIds } from "@/server/catalog";
import type { SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";
import type { WishlistMoveToCartDTO } from "@/types/cart";
import type { ProductCardDTO } from "@/types/catalog";

import { findVisitorWishlist } from "./identity";
import { findSavedItem, parseWishlistItem, PRODUCT_UNAVAILABLE_MESSAGE } from "./mutations";
import { loadWishlist } from "./read";

const NOT_SAVED_MESSAGE = "This product is no longer in your wishlist.";

/**
 * The variant to add: the one the shopper picked now, else the colourway saved with the item, else the
 * product's default when it has nothing else to choose (no second size or finish). Null means the
 * shopper has to choose on the product page first.
 */
function chooseVariant(picked: string | null, saved: string | null, product: ProductCardDTO): string | null {
  return picked ?? saved ?? (product.requiresOptionChoice ? null : product.defaultVariantId);
}

async function belongsToProduct(variantId: string, productId: string): Promise<boolean> {
  return (await db.productVariant.count({ where: { id: variantId, productId } })) > 0;
}

/**
 * Add one unit of a saved product to the cart, then take it off the wishlist. When the cart refuses
 * (sold out, line limit reached) the item stays saved and the cart's failure is returned as is.
 */
export async function moveWishlistItemToCart(
  user: SessionUser | null,
  input: WishlistItemInput,
): Promise<ActionResult<WishlistMoveToCartDTO>> {
  const parsed = parseWishlistItem(input);
  if (!parsed.ok) return parsed.failure;
  await io();

  const wishlist = await findVisitorWishlist(user);
  const saved = wishlist ? await findSavedItem(wishlist, parsed.item.productId) : null;
  if (!wishlist || !saved) return fail("NOT_FOUND", NOT_SAVED_MESSAGE);
  const [product] = await getProductCardsByIds([parsed.item.productId]);
  if (!product) return fail("NOT_FOUND", PRODUCT_UNAVAILABLE_MESSAGE);

  const variantId = chooseVariant(parsed.item.variantId, saved.variantId, product);
  if (!variantId) {
    return fail("VALIDATION", `Choose a colour and size for ${product.name} first.`, {
      variantId: ["Choose an option"],
    });
  }
  if (!(await belongsToProduct(variantId, product.id))) {
    return fail("VALIDATION", `That option is not available for ${product.name}.`, { variantId: ["Choose an option"] });
  }

  const added = await addCartLine(user, { variantId, quantity: 1 });
  if (!added.ok) return added;
  await db.wishlistItem.deleteMany({ where: { id: saved.id, wishlistId: wishlist.id } });
  const next = await loadWishlist(wishlist);
  return ok({ ...next, cart: added.data }, added.message ?? `${product.name} moved to your cart.`);
}
