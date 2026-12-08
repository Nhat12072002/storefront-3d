/**
 * Cart, wishlist and pricing DTOs. Money is integer cents. See src/types/catalog.ts for conventions.
 */
import type { DiscountType } from "@/generated/prisma/enums";
import type { Money } from "@/lib/money";

import type { ProductCardDTO, StockStatus } from "./catalog";

/** Something the shopper should know about a line after the server re-validated it. */
export type CartLineIssue =
  | "out_of_stock" // variant can no longer be bought; line is excluded from totals
  | "quantity_reduced" // requested quantity exceeded stock and was lowered
  | "unavailable"; // product was unpublished or deleted

export interface CartLineDTO {
  id: string;
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  brandName: string;
  variantName: string;
  colorName: string;
  colorHex: string;
  finish: string | null;
  size: string | null;
  sku: string;
  imageUrl: string | null;
  unitPrice: Money;
  compareAtPrice: Money | null;
  quantity: number;
  lineTotal: Money;
  /** Upper bound for the quantity stepper (stock and per-line cap). */
  maxQuantity: number;
  stockStatus: StockStatus;
  issues: CartLineIssue[];
  /**
   * One shopper-facing sentence that explains `issues` (for example "Only 2 of … are available. The
   * quantity was lowered to 2."), or null when the line has none. Lines left out of the totals (sold
   * out, unavailable) have `lineTotal` 0.
   */
  issueMessage?: string | null;
}

export interface AppliedCouponDTO {
  code: string;
  type: DiscountType;
  description: string | null;
  /** Amount taken off the subtotal (0 for free-shipping coupons). */
  discount: Money;
  isFreeShipping: boolean;
}

export interface ShippingMethodDTO {
  id: string;
  code: string;
  name: string;
  description: string;
  /** Price after free-shipping rules and coupons for the current cart. */
  price: Money;
  /** List price before free-shipping rules. */
  basePrice: Money;
  isFree: boolean;
  minDays: number;
  maxDays: number;
  /** e.g. "Arrives 12–15 Dec" */
  etaLabel: string;
}

export interface CartTotalsDTO {
  currency: string;
  itemCount: number;
  subtotal: Money;
  discountTotal: Money;
  /** null until a destination/method is known. */
  shippingTotal: Money | null;
  /** null until a destination is known. Tax is an estimate from src/server/tax. */
  taxTotal: Money | null;
  /** Subtotal − discounts + shipping + tax (unknown parts counted as 0). */
  grandTotal: Money;
  /** Remaining spend to unlock free standard shipping; 0 when unlocked; null when no such rule exists. */
  freeShippingRemaining: Money | null;
}

export interface CartDTO {
  /** null for a visitor who has never added anything. */
  id: string | null;
  lines: CartLineDTO[];
  coupon: AppliedCouponDTO | null;
  /** Why a previously applied coupon was dropped (expired, minimum not met…), if it was. */
  couponNotice: string | null;
  totals: CartTotalsDTO;
  updatedAt: string | null;
}

/** Destination used to estimate shipping and tax before checkout. */
export interface ShippingDestination {
  country: string;
  region?: string | null;
  postalCode?: string | null;
}

/** Authoritative quote for a cart + destination + method. Returned by the pricing service. */
export interface CartQuoteDTO {
  cart: CartDTO;
  destination: ShippingDestination | null;
  shippingMethods: ShippingMethodDTO[];
  selectedShippingMethodCode: string | null;
  totals: CartTotalsDTO;
}

export interface WishlistItemDTO {
  id: string;
  product: ProductCardDTO;
  /** Preferred colourway chosen when the item was saved. */
  variantId: string | null;
  addedAt: string;
}

export interface WishlistDTO {
  id: string | null;
  items: WishlistItemDTO[];
  /** Product ids for O(1) "is saved" checks in cards. */
  productIds: string[];
}

/**
 * Result of moving a wishlist item into the cart: the updated wishlist (so it is still a WishlistDTO)
 * plus the cart the item went into, for the cart mirror (`useCartStore.setCart`).
 */
export interface WishlistMoveToCartDTO extends WishlistDTO {
  cart: CartDTO;
}
