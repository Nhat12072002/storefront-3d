import "server-only";

import { io } from "next/cache";

import { checkQuantity, describeQuantityProblem } from "@/domain/inventory";
import { db } from "@/lib/db";
import { toFieldErrors } from "@/lib/validation/address";
import {
  addToCartSchema,
  removeCartLineSchema,
  updateCartLineSchema,
  type AddToCartInput,
  type RemoveCartLineInput,
  type UpdateCartLineInput,
} from "@/lib/validation/cart";
import type { SessionUser } from "@/types/account";
import { fail, ok, type ActionErrorCode, type ActionResult } from "@/types/action";
import type { CartDTO } from "@/types/cart";

import { cartVariantSelect, loadCartVariant, type CartVariantRow } from "./cart-rows";
import { isUniqueConstraintViolation } from "./db-errors";
import { ensureVisitorCart, findVisitorCart } from "./identity";
import { describeCartItem, isVariantForSale } from "./lines";
import { settleCart } from "./read";

/**
 * Cart line changes. Quantities are fitted to live stock and POLICIES.maxQuantityPerLine (through
 * src/domain/inventory.ts): when the shopper asks for more than can be sold, the line is set to what
 * is available and the result carries a message saying so; only "nothing can be added" is a failure.
 * Every function takes the session user resolved by the calling action and checks that the line
 * belongs to that visitor's cart.
 */
const PRODUCT_UNAVAILABLE_MESSAGE = "This product is no longer available.";
const LINE_MISSING_MESSAGE = "This item is no longer in your cart.";
const INVALID_QUANTITY_MESSAGE = "Check the quantity and try again.";
const CART_BUSY_MESSAGE = "Your cart changed at the same moment. Try again.";
/**
 * Rounds of read, fit and compare-and-set for one add. A round is lost only when another change to the
 * same line landed in between, so this many covers any real burst of clicks or tabs.
 */
const MAX_ADD_ATTEMPTS = 8;

type QuantityPlan =
  | { kind: "set"; quantity: number; message: string | null }
  | { kind: "rejected"; code: ActionErrorCode; message: string };

/**
 * Fit the quantity a line should hold. `inCart` is what the line holds now; when nothing beyond it can
 * be added the request is rejected, otherwise it is lowered to what is available.
 */
function planQuantity(requested: number, variant: CartVariantRow, inCart: number): QuantityPlan {
  const check = checkQuantity(requested, variant.inventory);
  if (check.kind === "ok") return { kind: "set", quantity: requested, message: null };
  const problem = describeQuantityProblem(check, describeCartItem(variant), inCart);
  if (check.kind === "sold_out") return { kind: "rejected", code: "OUT_OF_STOCK", message: problem };
  if (check.available <= inCart && requested > inCart) {
    const code: ActionErrorCode = check.kind === "over_line_limit" ? "CONFLICT" : "OUT_OF_STOCK";
    return { kind: "rejected", code, message: problem };
  }
  return { kind: "set", quantity: check.available, message: `${problem} Your cart now has ${check.available}.` };
}

/** The units the visitor's cart line of a variant holds, or null when there is no such line (or no cart). */
async function unitsInCart(cartId: string | null, variantId: string): Promise<number | null> {
  if (!cartId) return null;
  const line = await db.cartItem.findUnique({
    where: { cartId_variantId: { cartId, variantId } },
    select: { quantity: true },
  });
  return line ? line.quantity : null;
}

/**
 * Set a line to `quantity` units only if it still holds the `expected` units this add was planned from
 * (null: no line yet). False when another change got there first; the caller reads and plans again. A
 * plain upsert would let two simultaneous adds both write "what I read + mine" and lose one of them.
 */
async function setLineIfUnchanged(
  cartId: string,
  variantId: string,
  expected: number | null,
  quantity: number,
): Promise<boolean> {
  if (expected === null) {
    try {
      await db.cartItem.create({ data: { cartId, variantId, quantity }, select: { id: true } });
      return true;
    } catch (error) {
      if (isUniqueConstraintViolation(error)) return false;
      throw error;
    }
  }
  const { count } = await db.cartItem.updateMany({ where: { cartId, variantId, quantity: expected }, data: { quantity } });
  return count === 1;
}

/**
 * Add units of a variant, merging with the line that already holds it. Two adds at the same moment (a
 * double click, two tabs) both count: each one writes only over the quantity it planned from, and the
 * one that finds the line changed plans again from the new quantity.
 */
export async function addCartLine(user: SessionUser | null, input: AddToCartInput): Promise<ActionResult<CartDTO>> {
  const parsed = addToCartSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", INVALID_QUANTITY_MESSAGE, toFieldErrors(parsed.error));
  await io();

  const variant = await loadCartVariant(parsed.data.variantId);
  if (!variant || !isVariantForSale(variant)) return fail("NOT_FOUND", PRODUCT_UNAVAILABLE_MESSAGE);
  for (let attempt = 1; attempt <= MAX_ADD_ATTEMPTS; attempt += 1) {
    const existingCart = await findVisitorCart(user);
    const stored = await unitsInCart(existingCart?.id ?? null, variant.id);
    const inCart = stored ?? 0;
    const plan = planQuantity(inCart + parsed.data.quantity, variant, inCart);
    if (plan.kind === "rejected") return fail(plan.code, plan.message);

    // Only now is a cart created (and its cookie written), once something can go in it.
    const cart = await ensureVisitorCart(user);
    if (!(await setLineIfUnchanged(cart.id, variant.id, stored, plan.quantity))) continue;
    const view = await settleCart(cart, user);
    return ok(view.cart, plan.message ?? `${describeCartItem(variant)} is in your cart.`);
  }
  return fail("CONFLICT", CART_BUSY_MESSAGE);
}

/** Set a line's quantity; 0 removes the line. */
export async function updateCartLine(
  user: SessionUser | null,
  input: UpdateCartLineInput,
): Promise<ActionResult<CartDTO>> {
  const parsed = updateCartLineSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", INVALID_QUANTITY_MESSAGE, toFieldErrors(parsed.error));
  const { lineId, quantity } = parsed.data;
  if (quantity === 0) return removeCartLine(user, { lineId });
  await io();

  const cart = await findVisitorCart(user);
  const line = cart
    ? await db.cartItem.findFirst({
        where: { id: lineId, cartId: cart.id },
        select: { variant: { select: cartVariantSelect } },
      })
    : null;
  if (!cart || !line) return fail("NOT_FOUND", LINE_MISSING_MESSAGE);
  if (!isVariantForSale(line.variant)) {
    return fail("NOT_FOUND", `${describeCartItem(line.variant)} is no longer sold. Remove it from your cart.`);
  }
  const plan = planQuantity(quantity, line.variant, 0);
  if (plan.kind === "rejected") return fail(plan.code, plan.message);

  await db.cartItem.updateMany({ where: { id: lineId, cartId: cart.id }, data: { quantity: plan.quantity } });
  const view = await settleCart(cart, user);
  return ok(view.cart, plan.message ?? undefined);
}

/** Remove a line. Removing a line that is already gone is not an error. */
export async function removeCartLine(
  user: SessionUser | null,
  input: RemoveCartLineInput,
): Promise<ActionResult<CartDTO>> {
  const parsed = removeCartLineSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", LINE_MISSING_MESSAGE, toFieldErrors(parsed.error));
  await io();

  const cart = await findVisitorCart(user);
  if (cart) await db.cartItem.deleteMany({ where: { id: parsed.data.lineId, cartId: cart.id } });
  const view = await settleCart(cart, user);
  return ok(view.cart, "The item was removed from your cart.");
}
