import "server-only";

import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { mergeGuestCartIntoUser } from "@/server/cart";
import { mergeGuestWishlistIntoUser } from "@/server/wishlist";

/**
 * A merge that fails leaves the guest cart or wishlist where it was (still reachable through its
 * cookie until the next sign-in) instead of failing a sign-in that already succeeded. The error is
 * logged with context so it is not lost.
 */
async function mergeQuietly(what: string, merge: () => Promise<void>): Promise<void> {
  try {
    await merge();
  } catch (error) {
    console.error(`[account] The guest ${what} could not be merged into the account after sign-in.`, error);
  }
}

/**
 * Sign `userId` in on this browser: a new session (cookie included), the sign-in time, and the guest
 * cart and wishlist of this browser merged into the account while their cookies still exist (the
 * contract of mergeGuestCartIntoUser / mergeGuestWishlistIntoUser). Server Actions only.
 */
export async function startCustomerSession(userId: string): Promise<void> {
  await createSession(userId);
  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  await mergeQuietly("cart", () => mergeGuestCartIntoUser(userId));
  await mergeQuietly("wishlist", () => mergeGuestWishlistIntoUser(userId));
}
