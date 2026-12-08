import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * What the cart reads from the database: each line with its variant, the variant's stock and its
 * product (status, prices, images). Prices and stock are always read live, never from a cache, because
 * the cart is where a stale price or a sold-out variant would cost the shopper something.
 */
const inventorySelect = {
  quantity: true,
  reserved: true,
  lowStockThreshold: true,
  allowBackorder: true,
} satisfies Prisma.InventorySelect;

export const cartVariantSelect = {
  id: true,
  sku: true,
  name: true,
  colorName: true,
  colorKey: true,
  colorHex: true,
  finish: true,
  size: true,
  price: true,
  compareAtPrice: true,
  inventory: { select: inventorySelect },
  product: {
    select: {
      id: true,
      slug: true,
      name: true,
      status: true,
      basePrice: true,
      compareAtPrice: true,
      currency: true,
      brand: { select: { name: true } },
      images: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { url: true, colorKey: true } },
    },
  },
} satisfies Prisma.ProductVariantSelect;

const cartLineSelect = {
  id: true,
  quantity: true,
  variant: { select: cartVariantSelect },
} satisfies Prisma.CartItemSelect;

export const cartSelect = {
  id: true,
  token: true,
  userId: true,
  couponCode: true,
  updatedAt: true,
  items: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: cartLineSelect },
} satisfies Prisma.CartSelect;

export type CartRow = Prisma.CartGetPayload<{ select: typeof cartSelect }>;
export type CartLineRow = CartRow["items"][number];
export type CartVariantRow = Prisma.ProductVariantGetPayload<{ select: typeof cartVariantSelect }>;

export function loadCartRow(cartId: string): Promise<CartRow | null> {
  return db.cart.findUnique({ where: { id: cartId }, select: cartSelect });
}

export function loadCartVariant(variantId: string): Promise<CartVariantRow | null> {
  return db.productVariant.findUnique({ where: { id: variantId }, select: cartVariantSelect });
}
