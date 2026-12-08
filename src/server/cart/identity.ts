import "server-only";

import { db } from "@/lib/db";
import type { SessionUser } from "@/types/account";

import { isUniqueConstraintViolation } from "./db-errors";
import { createVisitorToken, readVisitorToken, writeVisitorToken } from "./visitor-token";

/**
 * Which cart a visitor owns.
 *
 * - A guest's cart is the one whose token is in the httpOnly cart cookie and that belongs to no account.
 * - A signed-in customer has exactly one cart (Cart.userId is unique); the cookie is pointed at it too.
 * - A cart that belongs to an account is never shown to a signed-out visitor, even when the cookie
 *   still points at it (after signing out on a shared computer): the guest starts a new cart instead.
 */
export interface CartRef {
  id: string;
  token: string;
}

const CART_REF_SELECT = { id: true, token: true } as const;

/** The visitor's cart, or null when there is none yet. Never writes, so it is safe during render. */
export async function findVisitorCart(user: SessionUser | null): Promise<CartRef | null> {
  if (user) return db.cart.findUnique({ where: { userId: user.id }, select: CART_REF_SELECT });
  const token = await readVisitorToken("cart");
  if (!token) return null;
  const cart = await db.cart.findUnique({ where: { token }, select: { ...CART_REF_SELECT, userId: true } });
  return cart && cart.userId === null ? { id: cart.id, token: cart.token } : null;
}

async function createCart(userId: string | null): Promise<CartRef> {
  try {
    return await db.cart.create({ data: { token: createVisitorToken(), userId }, select: CART_REF_SELECT });
  } catch (error) {
    // Two first writes of one account raced and the other one created the cart: use it.
    if (userId && isUniqueConstraintViolation(error)) {
      const existing = await db.cart.findUnique({ where: { userId }, select: CART_REF_SELECT });
      if (existing) return existing;
    }
    throw error;
  }
}

/**
 * The visitor's cart, created on first use, with the cart cookie pointing at it.
 * Server Actions only: it may set a cookie.
 */
export async function ensureVisitorCart(user: SessionUser | null): Promise<CartRef> {
  const cart = (await findVisitorCart(user)) ?? (await createCart(user?.id ?? null));
  await writeVisitorToken("cart", cart.token);
  return cart;
}
