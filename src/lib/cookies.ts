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
} as const;

const DAY_IN_SECONDS = 60 * 60 * 24;

export const COOKIE_MAX_AGE = {
  session: 30 * DAY_IN_SECONDS,
  cart: 60 * DAY_IN_SECONDS,
  wishlist: 365 * DAY_IN_SECONDS,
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
