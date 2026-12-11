import "server-only";

/**
 * Cart service: the shopper's cart, its coupon and its shipping estimate.
 *
 * Reads (`getCart`, `getCartQuote`) are request-time and never cached: render them inside `<Suspense>`.
 * Mutations take the session user the calling Server Action resolved, return `ActionResult`, and may
 * set the cart cookie, so call them from Server Actions only. Totals always come from the rules in
 * src/domain (pricing, coupons, shipping, tax, inventory).
 */
export { getCart, getCartQuote } from "./read";
export { addCartLine, removeCartLine, updateCartLine } from "./line-mutations";
export { applyCartCoupon, removeCartCoupon } from "./coupon-mutations";
export { setCartQuote } from "./quote-mutations";
export { mergeGuestCartIntoUser } from "./merge";

/* Building blocks for the checkout and wishlist services. Not for pages or components. */
export { loadCartView, loadVisitorCartView, settleCart, type CartViewRequest } from "./read";
export { buildCartView, type CartView, type CartViewOptions } from "./cart-view";
export { cartVariantSelect, loadCartVariant, type CartLineRow, type CartVariantRow } from "./cart-rows";
export { ensureVisitorCart, findVisitorCart, type CartRef } from "./identity";
export { describeCartItem, isVariantForSale, pickVariantImage, type PricedLine } from "./lines";
export {
  checkCoupon,
  countRedemptions,
  couponSelect,
  findCoupon,
  type AppliedCoupon,
  type CouponCheck,
  type CouponRow,
  type DbClient,
} from "./coupons";
export {
  getActiveShippingMethods,
  methodsForCountry,
  shippingMethodSelect,
  toShippingMethodRecord,
  type ShippingMethodRecord,
} from "./shipping-methods";
export { clearQuoteSelection, readQuoteSelection, writeQuoteSelection, type QuoteSelection } from "./quote-selection";
export { isRetryableTransactionError, isUniqueConstraintViolation } from "./db-errors";
export {
  clearVisitorToken,
  createVisitorToken,
  readVisitorToken,
  writeVisitorToken,
  type VisitorCookie,
} from "./visitor-token";
