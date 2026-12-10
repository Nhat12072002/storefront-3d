/**
 * Cookie names and shared options. Cookies are set only in Server Actions and Route Handlers.
 */
export const COOKIE_NAMES = {
  /** Opaque session token (httpOnly). Its SHA-256 hash is stored in the Session table. */
  session: "sotto_session",
  /** Opaque guest/user cart token (httpOnly) matching Cart.token. */
  cart: "sotto_cart",
  /** Opaque guest/user wishlist token (httpOnly) matching Wishlist.token. */
  wishlist: "sotto_wishlist",
  /**
   * Set only for an administrator who previews a draft appearance on the store ("1"). It names no
   * draft: the store looks the draft up by the signed-in administrator, so a copied cookie shows
   * nothing to anyone else.
   */
  appearancePreview: "sotto_appearance_preview",
} as const;

const DAY_IN_SECONDS = 60 * 60 * 24;
const CART_MAX_AGE_SECONDS = 60 * DAY_IN_SECONDS;

/**
 * How long each cookie lasts, in seconds: the one source for the code that sets them and for the
 * privacy policy that lists them (src/content/policies.ts), so the policy cannot drift from the code.
 */
export const COOKIE_MAX_AGE = {
  session: 30 * DAY_IN_SECONDS,
  cart: CART_MAX_AGE_SECONDS,
  /**
   * Where the cart is estimated to and the shipping picked (src/server/cart/quote-selection.ts): it
   * lasts as long as the cart it prices.
   */
  cartQuote: CART_MAX_AGE_SECONDS,
  wishlist: 365 * DAY_IN_SECONDS,
  /**
   * Proof that this browser placed an order (src/server/checkout/confirmation.ts). Long enough to come
   * back from a hosted payment page and reload the confirmation, short enough to expire.
   */
  orderConfirmation: DAY_IN_SECONDS,
  /** A preview ends on its own after an hour, so a forgotten one never lingers. */
  appearancePreview: 60 * 60,
} as const;

/** Base attributes for every first-party cookie the app sets. */
export function baseCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
