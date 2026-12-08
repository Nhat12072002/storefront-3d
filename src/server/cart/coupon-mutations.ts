import "server-only";

import { io } from "next/cache";

import { db } from "@/lib/db";
import { toFieldErrors } from "@/lib/validation/address";
import { applyCouponSchema, type ApplyCouponInput } from "@/lib/validation/cart";
import type { SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";
import type { CartDTO } from "@/types/cart";

import { checkCoupon } from "./coupons";
import { findVisitorCart } from "./identity";
import { loadCartView, settleCart } from "./read";

/** Form field of the coupon input, so errors can be shown under it. */
const COUPON_FIELD = "code";
const EMPTY_CART_MESSAGE = "Add something to your cart before you use a code.";

/**
 * Apply a coupon code to the visitor's cart. The code is checked now against the cart's purchasable
 * subtotal and, for a signed-in customer, their earlier redemptions; checkout checks it again with the
 * order email. A code that does not apply yet (minimum spend) is refused with the amount still missing.
 */
export async function applyCartCoupon(
  user: SessionUser | null,
  input: ApplyCouponInput,
): Promise<ActionResult<CartDTO>> {
  const parsed = applyCouponSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Enter a valid code.", toFieldErrors(parsed.error));
  await io();

  const cart = await findVisitorCart(user);
  const view = await loadCartView(cart, { user });
  if (!cart || view.cart.totals.itemCount === 0) {
    return fail("VALIDATION", EMPTY_CART_MESSAGE, { [COUPON_FIELD]: [EMPTY_CART_MESSAGE] });
  }
  const check = await checkCoupon(parsed.data.code, {
    subtotal: view.cart.totals.subtotal,
    now: new Date(),
    email: user?.email ?? null,
  });
  if (check.kind === "none") return fail("VALIDATION", "Enter a valid code.");
  if (check.kind === "rejected") return fail("COUPON_INVALID", check.message, { [COUPON_FIELD]: [check.message] });

  await db.cart.update({ where: { id: cart.id }, data: { couponCode: check.coupon.code } });
  const settled = await settleCart(cart, user);
  return ok(settled.cart, `${check.coupon.code} is applied.`);
}

/** Take the coupon off the visitor's cart. Removing when there is none is not an error. */
export async function removeCartCoupon(user: SessionUser | null): Promise<ActionResult<CartDTO>> {
  await io();
  const cart = await findVisitorCart(user);
  if (cart) await db.cart.updateMany({ where: { id: cart.id }, data: { couponCode: null } });
  const view = await settleCart(cart, user);
  return ok(view.cart, "The code was removed.");
}
