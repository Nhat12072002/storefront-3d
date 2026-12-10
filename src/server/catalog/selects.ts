import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { ProductStatus } from "@/generated/prisma/enums";

/**
 * What the storefront may show: published products that can actually be bought.
 * An ACTIVE product without variants has nothing to add to a cart, so it stays hidden until it gets one.
 */
export const VISIBLE_PRODUCT_WHERE = {
  status: ProductStatus.ACTIVE,
  variants: { some: {} },
} satisfies Prisma.ProductWhereInput;

/**
 * The best-seller ranking: units sold, then name, then id. The "Best seller" flag and the best-seller
 * rail both read it, so they break ties the same way and the rail's first cards are the flagged ones.
 */
export const BEST_SELLER_ORDER = [{ salesCount: "desc" }, { name: "asc" }, { id: "asc" }] satisfies
  Prisma.ProductOrderByWithRelationInput[];

const VARIANT_ORDER = [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }] satisfies
  Prisma.ProductVariantOrderByWithRelationInput[];

const inventorySelect = {
  quantity: true,
  reserved: true,
  lowStockThreshold: true,
  allowBackorder: true,
} satisfies Prisma.InventorySelect;

const variantSelect = {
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
  isDefault: true,
  inventory: { select: inventorySelect },
} satisfies Prisma.ProductVariantSelect;

const imageSelect = {
  id: true,
  url: true,
  alt: true,
  colorKey: true,
  position: true,
  width: true,
  height: true,
} satisfies Prisma.ProductImageSelect;

/** Columns a product card needs. Long copy and JSON columns are left out on purpose. */
export const productCardSelect = {
  id: true,
  slug: true,
  name: true,
  tagline: true,
  basePrice: true,
  compareAtPrice: true,
  currency: true,
  badge: true,
  publishedAt: true,
  ratingAverage: true,
  ratingCount: true,
  brand: { select: { slug: true, name: true } },
  category: { select: { slug: true, name: true } },
  images: { orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }], select: imageSelect },
  variants: { orderBy: VARIANT_ORDER, select: variantSelect },
} satisfies Prisma.ProductSelect;

export const productDetailSelect = {
  ...productCardSelect,
  status: true,
  description: true,
  materials: true,
  dimensions: true,
  weightGrams: true,
  specs: true,
  highlights: true,
  faqs: true,
  model3d: true,
  tags: true,
  seoTitle: true,
  seoDescription: true,
  socialImageUrl: true,
  updatedAt: true,
  collections: {
    orderBy: { collection: { position: "asc" } },
    select: { collection: { select: { slug: true, name: true } } },
  },
} satisfies Prisma.ProductSelect;

/** Columns the listing filters, facets and sorts work on. No images, no copy. */
export const listingProductSelect = {
  id: true,
  name: true,
  tags: true,
  basePrice: true,
  compareAtPrice: true,
  ratingAverage: true,
  ratingCount: true,
  salesCount: true,
  isFeatured: true,
  publishedAt: true,
  brand: { select: { slug: true, name: true } },
  category: { select: { slug: true, name: true } },
  collections: { select: { position: true, collection: { select: { slug: true } } } },
  variants: {
    orderBy: VARIANT_ORDER,
    select: {
      colorKey: true,
      colorName: true,
      colorHex: true,
      size: true,
      price: true,
      compareAtPrice: true,
      inventory: { select: inventorySelect },
    },
  },
} satisfies Prisma.ProductSelect;

export type ProductCardRow = Prisma.ProductGetPayload<{ select: typeof productCardSelect }>;
export type ProductDetailRow = Prisma.ProductGetPayload<{ select: typeof productDetailSelect }>;
export type ListingProductRow = Prisma.ProductGetPayload<{ select: typeof listingProductSelect }>;
export type ProductVariantRow = ProductCardRow["variants"][number];
export type ProductImageRow = ProductCardRow["images"][number];
