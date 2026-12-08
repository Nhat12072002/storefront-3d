/**
 * Product rows. Copy, specs and the 3D descriptor come from the authored product; the denormalised
 * counters (units sold, rating) come from the generated orders and reviews, so the cards agree with the
 * history behind them.
 */
import { STORE } from "@/config/store";
import { buildProductSearchText } from "@/domain/catalog/search";
import { ProductStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";

import { daysBefore } from "../support/clock";
import { seedId } from "../support/ids";

import type { CatalogProduct } from "./catalog";
import { buildModelDescriptor } from "./model-descriptor";

/** Separator of Product.tags, the format splitTags() in src/server/catalog/json-columns.ts reads. */
export const TAG_SEPARATOR = ",";

/** Days a product spends as a draft before it is published. */
const DRAFT_DAYS_BEFORE_PUBLISHING = 21;

export interface ProductStats {
  salesCount: number;
  ratingAverage: number;
  ratingCount: number;
}

const NO_STATS: ProductStats = { salesCount: 0, ratingAverage: 0, ratingCount: 0 };

/** Tags are stored lowercase without spaces around the separator. */
export function formatTags(tags: readonly string[]): string {
  return tags.map((tag) => tag.trim().toLowerCase()).join(TAG_SEPARATOR);
}

export function buildSearchText(product: CatalogProduct): string {
  return buildProductSearchText({
    name: product.seed.name,
    brandName: product.brandName,
    categoryName: product.categoryName,
    tags: product.seed.tags,
    colorNames: [...new Set(product.variants.map((variant) => variant.colorName))],
  });
}

export function buildProductRow(product: CatalogProduct, stats: ProductStats = NO_STATS): Prisma.ProductCreateManyInput {
  const { seed } = product;
  return {
    id: product.id,
    slug: seed.slug,
    name: seed.name,
    tagline: seed.tagline,
    description: seed.description.join("\n\n"),
    status: ProductStatus.ACTIVE,
    badge: seed.badge ?? null,
    brandId: seedId("brand", seed.brand),
    categoryId: seedId("category", seed.category),
    basePrice: seed.priceCents,
    compareAtPrice: seed.compareAtCents ?? null,
    currency: STORE.currency,
    materials: seed.materials,
    dimensions: seed.dimensions,
    weightGrams: seed.weightGrams,
    specs: seed.specs.map((spec) => ({ ...spec })),
    highlights: [...seed.highlights],
    faqs: seed.faqs.map((faq) => ({ ...faq })),
    model3d: buildModelDescriptor(seed),
    tags: formatTags(seed.tags),
    searchText: buildSearchText(product),
    isFeatured: seed.isFeatured ?? false,
    publishedAt: product.publishedAt,
    ratingAverage: stats.ratingAverage,
    ratingCount: stats.ratingCount,
    salesCount: stats.salesCount,
    seoTitle: seed.seoTitle,
    seoDescription: seed.seoDescription,
    createdAt: daysBefore(product.publishedAt, DRAFT_DAYS_BEFORE_PUBLISHING),
    updatedAt: product.publishedAt,
  };
}

export function buildProductRows(
  catalog: readonly CatalogProduct[],
  statsById: ReadonlyMap<string, ProductStats>,
): Prisma.ProductCreateManyInput[] {
  return catalog.map((product) => buildProductRow(product, statsById.get(product.id)));
}
