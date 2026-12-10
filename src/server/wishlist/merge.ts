import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { clearVisitorToken, isUniqueConstraintViolation, readVisitorToken, writeVisitorToken } from "@/server/cart";

const mergeWishlistSelect = {
  id: true,
  token: true,
  userId: true,
  items: { select: { productId: true, variantId: true, createdAt: true } },
} satisfies Prisma.WishlistSelect;

type MergeWishlist = Prisma.WishlistGetPayload<{ select: typeof mergeWishlistSelect }>;

/** Products saved as a guest join the account's list; for a product on both, the account's choice wins. */
async function mergeWishlists(guest: MergeWishlist, owned: MergeWishlist): Promise<void> {
  const ownedItems = new Map(owned.items.map((item) => [item.productId, item]));
  await db.$transaction(async (tx) => {
    for (const item of guest.items) {
      const existing = ownedItems.get(item.productId);
      if (!existing) {
        await tx.wishlistItem.create({
          data: {
            wishlistId: owned.id,
            productId: item.productId,
            variantId: item.variantId,
            createdAt: item.createdAt,
          },
        });
      } else if (existing.variantId === null && item.variantId !== null) {
        await tx.wishlistItem.updateMany({
          where: { wishlistId: owned.id, productId: item.productId },
          data: { variantId: item.variantId },
        });
      }
    }
    await tx.wishlist.deleteMany({ where: { id: guest.id, userId: null } });
  });
  await writeVisitorToken("wishlist", owned.token);
}

/** The account has no wishlist yet: the guest's becomes it (the cookie already points at it). */
async function adoptGuestWishlist(guest: MergeWishlist, userId: string): Promise<void> {
  try {
    await db.wishlist.updateMany({ where: { id: guest.id, userId: null }, data: { userId } });
  } catch (error) {
    if (!isUniqueConstraintViolation(error)) throw error;
    // A parallel request gave the account a wishlist in the meantime: merge into that one instead.
    const owned = await db.wishlist.findUnique({ where: { userId }, select: mergeWishlistSelect });
    if (owned) return mergeWishlists(guest, owned);
    throw error;
  }
}

async function mergeOnce(userId: string): Promise<void> {
  const token = await readVisitorToken("wishlist");
  const [guest, owned] = await Promise.all([
    token ? db.wishlist.findUnique({ where: { token }, select: mergeWishlistSelect }) : null,
    db.wishlist.findUnique({ where: { userId }, select: mergeWishlistSelect }),
  ]);
  if (guest && guest.userId === null) {
    return owned ? mergeWishlists(guest, owned) : adoptGuestWishlist(guest, userId);
  }
  if (owned) return writeVisitorToken("wishlist", owned.token);
  if (guest) await clearVisitorToken("wishlist");
}

/**
 * Merge this browser's guest wishlist into the account's wishlist.
 *
 * Contract for the auth actions: call it in sign-in and sign-up right after `createSession(userId)`,
 * next to `mergeGuestCartIntoUser`, while the guest cookies still exist. It never throws for a missing
 * or foreign wishlist. Products saved on both keep the account's preferred colourway (or the guest's
 * when the account had none); the guest wishlist is deleted and the cookie points at the account's.
 *
 * Two merges of one browser can run at once (a sign-in sent twice). The one that finishes second then
 * adds a product the first already added and the unique index refuses its transaction: it reads both
 * wishlists again, finds the guest's gone, and only points the cookie at the account's.
 */
export async function mergeGuestWishlistIntoUser(userId: string): Promise<void> {
  try {
    await mergeOnce(userId);
  } catch (error) {
    if (!isUniqueConstraintViolation(error)) throw error;
    await mergeOnce(userId);
  }
}
