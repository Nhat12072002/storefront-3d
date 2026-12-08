import "server-only";

import { io } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { SessionUser } from "@/types/account";
import type { CartDTO, CartQuoteDTO } from "@/types/cart";

import { loadCartRow } from "./cart-rows";
import { buildCartView, type CartView } from "./cart-view";
import { findVisitorCart, type CartRef } from "./identity";
import { readQuoteSelection, type QuoteSelection } from "./quote-selection";

export interface CartViewRequest {
  user: SessionUser | null;
  /** Destination and method to price for; defaults to the estimate stored in this browser. */
  selection?: QuoteSelection;
  /** Email for per-customer coupon limits; defaults to the signed-in customer's (null for guests). */
  email?: string | null;
}

/**
 * Price a known cart (or the empty cart for `null`). Request-time: it reads cookies, live stock and
 * the clock, so it is never cached.
 */
export async function loadCartView(cart: CartRef | null, request: CartViewRequest): Promise<CartView> {
  await io();
  const [row, selection] = await Promise.all([
    cart ? loadCartRow(cart.id) : null,
    request.selection ?? readQuoteSelection(),
  ]);
  const email = request.email === undefined ? (request.user?.email ?? null) : request.email;
  return buildCartView(row, { email, selection, now: new Date() });
}

/** Price the cart the visitor owns: the account's cart when signed in, else the guest cookie's. */
export async function loadVisitorCartView(request: CartViewRequest): Promise<CartView> {
  await io();
  return loadCartView(await findVisitorCart(request.user), request);
}

/**
 * Price a cart after a change, then write back what the shopper can no longer have: quantities that
 * stock lowered and a stored coupon that can never apply again. The returned view still carries the
 * line issues and the coupon notice, so the shopper is told once.
 */
export async function settleCart(cart: CartRef | null, user: SessionUser | null): Promise<CartView> {
  const view = await loadCartView(cart, { user });
  if (!cart) return view;
  const reduced = view.lines.filter((line) => line.isPurchasable && line.dto.quantity < line.storedQuantity);
  const isCouponDead = view.coupon.kind === "rejected" && view.coupon.isPermanent;
  if (reduced.length === 0 && !isCouponDead) return view;
  await db.$transaction([
    ...reduced.map((line) =>
      db.cartItem.updateMany({ where: { id: line.dto.id, cartId: cart.id }, data: { quantity: line.dto.quantity } }),
    ),
    ...(isCouponDead ? [db.cart.updateMany({ where: { id: cart.id }, data: { couponCode: null } })] : []),
  ]);
  return view;
}

/**
 * The visitor's cart: lines re-checked against live stock and prices, coupon, and shipping and tax
 * for the destination they chose (null until they chose one). An empty cart when there is none.
 *
 * Request-time data, never `'use cache'`: render the component that awaits it inside `<Suspense>`.
 */
export async function getCart(): Promise<CartDTO> {
  await io();
  const view = await loadVisitorCartView({ user: await getCurrentUser() });
  return view.cart;
}

/** The cart plus the shipping options for the stored destination. Request-time, like `getCart`. */
export async function getCartQuote(): Promise<CartQuoteDTO> {
  await io();
  const view = await loadVisitorCartView({ user: await getCurrentUser() });
  return view.quote;
}
