/**
 * Validation for cart, coupon and shipping-estimate input. Shared by the cart Server Actions and
 * the cart service, which validates again because services can be called from anywhere.
 *
 * Quantities are only checked for shape here: the cart service enforces stock and the per-line
 * cap with messages that say how many units are available.
 */
import { z } from "zod";

import { SHIPPING_COUNTRIES } from "@/config/store";

/** Upper bound that only rejects nonsense; stock and POLICIES.maxQuantityPerLine are enforced by the service. */
export const QUANTITY_SANITY_LIMIT = 999;
export const COUPON_CODE_MAX_LENGTH = 40;
const ID_MAX_LENGTH = 64;
const SHIPPING_METHOD_CODE_MAX_LENGTH = 40;
const REGION_MAX_LENGTH = 80;
const POSTAL_CODE_MAX_LENGTH = 12;

const COUNTRY_CODES: readonly string[] = SHIPPING_COUNTRIES.map((country) => country.code);

export const recordIdSchema = z.string().trim().min(1, "Missing identifier").max(ID_MAX_LENGTH, "Unknown identifier");

const quantitySchema = z.coerce
  .number({ error: "Enter a quantity" })
  .int("Enter a whole number")
  .max(QUANTITY_SANITY_LIMIT, "Enter a smaller quantity");

export const addToCartSchema = z.object({
  variantId: recordIdSchema,
  quantity: quantitySchema.min(1, "Add at least one").default(1),
});
export type AddToCartInput = z.infer<typeof addToCartSchema>;

export const updateCartLineSchema = z.object({
  lineId: recordIdSchema,
  /** 0 removes the line. */
  quantity: quantitySchema.min(0, "Enter a quantity of 0 or more"),
});
export type UpdateCartLineInput = z.infer<typeof updateCartLineSchema>;

/** Codes are stored uppercase (see prisma/schema.prisma), so input is trimmed and uppercased first. */
export const couponCodeSchema = z
  .string({ error: "Enter a code" })
  .trim()
  .toUpperCase()
  .pipe(
    z
      .string()
      .min(1, "Enter a code")
      .max(COUPON_CODE_MAX_LENGTH, "This code is too long")
      .regex(/^[A-Z0-9_-]+$/, "Codes contain only letters, numbers and dashes"),
  );

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value.toUpperCase() : null));

/** Where an estimate is for. Only the country is required; the region drives tax in some countries. */
export const shippingDestinationSchema = z.object({
  country: z
    .string({ error: "Choose a country" })
    .trim()
    .toUpperCase()
    .refine((code) => COUNTRY_CODES.includes(code), "We do not ship to this country yet"),
  region: optionalTrimmed(REGION_MAX_LENGTH),
  postalCode: optionalTrimmed(POSTAL_CODE_MAX_LENGTH),
});

export const shippingMethodCodeSchema = z
  .string({ error: "Choose a shipping method" })
  .trim()
  .toLowerCase()
  .min(1, "Choose a shipping method")
  .max(SHIPPING_METHOD_CODE_MAX_LENGTH, "Choose a shipping method from the list");

export const quoteRequestSchema = z.object({
  destination: shippingDestinationSchema.nullish().transform((value) => value ?? null),
  shippingMethodCode: shippingMethodCodeSchema.nullish().transform((value) => value ?? null),
});
export type QuoteRequestInput = z.input<typeof quoteRequestSchema>;
export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

export const removeCartLineSchema = z.object({ lineId: recordIdSchema });
export type RemoveCartLineInput = z.infer<typeof removeCartLineSchema>;

export const applyCouponSchema = z.object({ code: couponCodeSchema });
export type ApplyCouponInput = z.input<typeof applyCouponSchema>;

/**
 * A product on the wishlist. `variantId` is the preferred colourway (optional): when it is given it
 * must belong to the product, which the wishlist service checks.
 */
export const wishlistItemSchema = z.object({
  productId: recordIdSchema,
  variantId: recordIdSchema.nullish().transform((value) => value ?? null),
});
export type WishlistItemInput = z.input<typeof wishlistItemSchema>;
export type WishlistItem = z.infer<typeof wishlistItemSchema>;

/** What callers send to the cart actions (before defaults and coercion). */
export type AddToCartRequest = z.input<typeof addToCartSchema>;
export type UpdateCartLineRequest = z.input<typeof updateCartLineSchema>;
