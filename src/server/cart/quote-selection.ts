import "server-only";

import { cookies } from "next/headers";

import { COOKIE_MAX_AGE, baseCookieOptions } from "@/lib/cookies";
import { quoteRequestSchema, type QuoteRequest } from "@/lib/validation/cart";

/**
 * Where the visitor wants their cart estimated to (country, region, postal code) and which shipping
 * method they picked, so the drawer, the cart page and checkout show the same totals.
 *
 * The Cart table has no columns for it, and it is not worth one: it is a preference of this browser,
 * not part of the cart. It lives in its own httpOnly cookie, base64url-encoded JSON, and is validated
 * with the same schema as the action input every time it is read, because a cookie is visitor input.
 */
export const CART_QUOTE_COOKIE = "sotto_cart_quote";

export type QuoteSelection = QuoteRequest;

export const EMPTY_QUOTE_SELECTION: QuoteSelection = { destination: null, shippingMethodCode: null };

function decode(raw: string): unknown {
  try {
    return JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

/** The stored selection, or an empty one when there is none or it is malformed. Safe during render. */
export async function readQuoteSelection(): Promise<QuoteSelection> {
  const raw = (await cookies()).get(CART_QUOTE_COOKIE)?.value;
  if (!raw) return EMPTY_QUOTE_SELECTION;
  const parsed = quoteRequestSchema.safeParse(decode(raw));
  return parsed.success ? parsed.data : EMPTY_QUOTE_SELECTION;
}

/** Forget the selection (an expired cookie with the same attributes). Server Actions only. */
export async function clearQuoteSelection(): Promise<void> {
  (await cookies()).set(CART_QUOTE_COOKIE, "", { ...baseCookieOptions(0), expires: new Date(0) });
}

/** Remember a selection. Server Actions only. */
export async function writeQuoteSelection(selection: QuoteSelection): Promise<void> {
  const value = Buffer.from(JSON.stringify(selection), "utf8").toString("base64url");
  (await cookies()).set(CART_QUOTE_COOKIE, value, baseCookieOptions(COOKIE_MAX_AGE.cart));
}
