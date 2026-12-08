import "server-only";

/**
 * Wishlist service: products a shopper saved, as a guest (cookie) or on their account.
 *
 * `getWishlist` is request-time and never cached: render it inside `<Suspense>`. Mutations take the
 * session user the calling Server Action resolved, return `ActionResult`, and may set the wishlist
 * cookie, so call them from Server Actions only.
 */
export { getWishlist, loadVisitorWishlist } from "./read";
export { removeWishlistItem, toggleWishlistItem } from "./mutations";
export { moveWishlistItemToCart } from "./move-to-cart";
export { mergeGuestWishlistIntoUser } from "./merge";
