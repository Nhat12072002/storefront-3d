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

/** Add units of a variant, merging with the line that already holds it. */
export async function addCartLine(user: SessionUser | null, input: AddToCartInput): Promise<ActionResult<CartDTO>> {
  const parsed = addToCartSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", INVALID_QUANTITY_MESSAGE, toFieldErrors(parsed.error));
  await io();

  const variant = await loadCartVariant(parsed.data.variantId);
  if (!variant || !isVariantForSale(variant)) return fail("NOT_FOUND", PRODUCT_UNAVAILABLE_MESSAGE);
  const existingCart = await findVisitorCart(user);
  const existingLine = existingCart
    ? await db.cartItem.findUnique({
        where: { cartId_variantId: { cartId: existingCart.id, variantId: variant.id } },
        select: { quantity: true },
      })
    : null;
  const inCart = existingLine?.quantity ?? 0;
  const plan = planQuantity(inCart + parsed.data.quantity, variant, inCart);
  if (plan.kind === "rejected") return fail(plan.code, plan.message);

  const cart = await ensureVisitorCart(user);
  await db.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } },
    create: { cartId: cart.id, variantId: variant.id, quantity: plan.quantity },
    update: { quantity: plan.quantity },
  });
  const view = await settleCart(cart, user);
  return ok(view.cart, plan.message ?? `${describeCartItem(variant)} is in your cart.`);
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
