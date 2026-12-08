import "server-only";

import { db } from "@/lib/db";
import { createVisitorToken, isUniqueConstraintViolation, readVisitorToken, writeVisitorToken } from "@/server/cart";
import type { SessionUser } from "@/types/account";

/**
 * Which wishlist a visitor owns. Same rules as the cart (src/server/cart/identity.ts): a guest's
 * wishlist is the account-less one named by the httpOnly wishlist cookie, a signed-in customer has
 * exactly one, and an account's wishlist is never shown to a signed-out visitor.
 */
export interface WishlistRef {
  id: string;
  token: string;
}

const WISHLIST_REF_SELECT = { id: true, token: true } as const;

/** The visitor's wishlist, or null when there is none yet. Never writes, so it is safe during render. */
export async function findVisitorWishlist(user: SessionUser | null): Promise<WishlistRef | null> {
  if (user) return db.wishlist.findUnique({ where: { userId: user.id }, select: WISHLIST_REF_SELECT });
  const token = await readVisitorToken("wishlist");
  if (!token) return null;
  const wishlist = await db.wishlist.findUnique({ where: { token }, select: { ...WISHLIST_REF_SELECT, userId: true } });
  return wishlist && wishlist.userId === null ? { id: wishlist.id, token: wishlist.token } : null;
}

async function createWishlist(userId: string | null): Promise<WishlistRef> {
  try {
    return await db.wishlist.create({ data: { token: createVisitorToken(), userId }, select: WISHLIST_REF_SELECT });
  } catch (error) {
    // Two first saves of one account raced and the other one created the wishlist: use it.
    if (userId && isUniqueConstraintViolation(error)) {
      const existing = await db.wishlist.findUnique({ where: { userId }, select: WISHLIST_REF_SELECT });
      if (existing) return existing;
    }
    throw error;
  }
}

/** The visitor's wishlist, created on first use, with the cookie pointing at it. Server Actions only. */
export async function ensureVisitorWishlist(user: SessionUser | null): Promise<WishlistRef> {
  const wishlist = (await findVisitorWishlist(user)) ?? (await createWishlist(user?.id ?? null));
  await writeVisitorToken("wishlist", wishlist.token);
  return wishlist;
}
