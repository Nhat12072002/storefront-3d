import "server-only";

import { io } from "next/cache";

import { SHIPPING_COUNTRIES } from "@/config/store";
import { toFieldErrors } from "@/lib/validation/address";
import { quoteRequestSchema, type QuoteRequestInput } from "@/lib/validation/cart";
import type { SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";
import type { CartQuoteDTO } from "@/types/cart";

import { findVisitorCart } from "./identity";
import { loadCartView } from "./read";
import { writeQuoteSelection } from "./quote-selection";

function countryName(code: string): string {
  return SHIPPING_COUNTRIES.find((country) => country.code === code)?.name ?? code;
}

/**
 * Choose where the cart is estimated to and which shipping method to price. The choice is remembered
 * for this browser, so the drawer, the cart page and checkout show the same shipping and tax.
 * A method that does not deliver to the country is replaced by the first one that does, and the
 * result says so.
 */
export async function setCartQuote(
  user: SessionUser | null,
  input: QuoteRequestInput,
): Promise<ActionResult<CartQuoteDTO>> {
  const parsed = quoteRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION", "Check the destination and try again.", toFieldErrors(parsed.error));
  }
  await io();

  await writeQuoteSelection(parsed.data);
  const view = await loadCartView(await findVisitorCart(user), { user, selection: parsed.data });
  const { destination, shippingMethodCode } = parsed.data;
  const isMethodReplaced =
    destination !== null && shippingMethodCode !== null && view.selectedMethod?.code !== shippingMethodCode;
  if (destination && isMethodReplaced) {
    const fallback = view.selectedMethod ? ` ${view.selectedMethod.name} is selected instead.` : "";
    return ok(view.quote, `That shipping method does not deliver to ${countryName(destination.country)}.${fallback}`);
  }
  return ok(view.quote);
}
