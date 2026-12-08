"use server";

import { refresh } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import { toFieldErrors } from "@/lib/validation/address";
import {
  addToCartSchema,
  applyCouponSchema,
  quoteRequestSchema,
  removeCartLineSchema,
  updateCartLineSchema,
  type AddToCartRequest,
  type ApplyCouponInput,
  type QuoteRequestInput,
  type RemoveCartLineInput,
  type UpdateCartLineRequest,
} from "@/lib/validation/cart";
import {
  addCartLine,
  applyCartCoupon,
  removeCartCoupon,
  removeCartLine,
  setCartQuote,
  updateCartLine,
} from "@/server/cart";
import { fail, type ActionResult } from "@/types/action";
import type { CartDTO, CartQuoteDTO } from "@/types/cart";

/*
 * Cart actions. Each one validates its input, resolves the visitor from the session (actions are public
 * endpoints), calls the cart service and, after a change, re-renders the current route so every cart
 * read on the page shows it. Pass `result.data` to `useCartStore.setCart` for the header count.
 * Expected failures (sold out, unknown code, line limit) come back as `{ ok: false }` with a message.
 */

/** Add units of a variant (`quantity` defaults to 1). Quantities are fitted to stock and the line limit. */
export async function addToCartAction(input: AddToCartRequest): Promise<ActionResult<CartDTO>> {
  const parsed = addToCartSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Check the quantity and try again.", toFieldErrors(parsed.error));
  const result = await addCartLine(await getCurrentUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}

/** Set a line's quantity; 0 removes it. */
export async function updateCartLineAction(input: UpdateCartLineRequest): Promise<ActionResult<CartDTO>> {
  const parsed = updateCartLineSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Check the quantity and try again.", toFieldErrors(parsed.error));
  const result = await updateCartLine(await getCurrentUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}

export async function removeCartLineAction(input: RemoveCartLineInput): Promise<ActionResult<CartDTO>> {
  const parsed = removeCartLineSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "This item is no longer in your cart.", toFieldErrors(parsed.error));
  const result = await removeCartLine(await getCurrentUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}

/** Apply a discount code. Field errors come back under `code`. */
export async function applyCouponAction(input: ApplyCouponInput): Promise<ActionResult<CartDTO>> {
  const parsed = applyCouponSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Enter a valid code.", toFieldErrors(parsed.error));
  const result = await applyCartCoupon(await getCurrentUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}

export async function removeCouponAction(): Promise<ActionResult<CartDTO>> {
  const result = await removeCartCoupon(await getCurrentUser());
  if (result.ok) refresh();
  return result;
}

/**
 * Choose the destination (country, optional region and postal code) and shipping method the cart and
 * checkout price for. Returns the quote: available methods with prices and arrival dates, and totals.
 */
export async function setCartQuoteAction(input: QuoteRequestInput): Promise<ActionResult<CartQuoteDTO>> {
  const parsed = quoteRequestSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Choose a country we ship to.", toFieldErrors(parsed.error));
  const result = await setCartQuote(await getCurrentUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}
