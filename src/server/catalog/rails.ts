import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { filterListing, sortByDiscount } from "@/domain/catalog/listing";
import { rankRelatedProducts } from "@/domain/catalog/merchandising";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { clamp } from "@/lib/utils";
import { isValidSlug } from "@/lib/validation/listing";
import { CacheTags } from "@/server/cache-tags";
import type { ProductCardDTO } from "@/types/catalog";

import { loadCardContext } from "./context";
import { loadListingScope } from "./listing-scope";
import { toProductCardDTO } from "./mappers";
import { getProductCardsByIds } from "./products";
import { VISIBLE_PRODUCT_WHERE, productCardSelect } from "./selects";

// Product rails for the homepage and product pages. Lifetime of every read: see the note in ./context.ts.

const MAX_RAIL_LIMIT = 24;

interface CardQuery {
  where: Prisma.ProductWhereInput;
  orderBy: Prisma.ProductOrderByWithRelationInput[];
  limit: number;
}

function toRailLimit(limit: number): number {
  return Number.isFinite(limit) ? clamp(Math.floor(limit), 1, MAX_RAIL_LIMIT) : 1;
}

async function findCards({ where, orderBy, limit }: CardQuery): Promise<ProductCardDTO[]> {
  const [rows, context] = await Promise.all([
    db.product.findMany({
      where: { AND: [VISIBLE_PRODUCT_WHERE, where] },
      orderBy,
      take: toRailLimit(limit),
      select: productCardSelect,
    }),
    loadCardContext(),
  ]);
  return rows.map((row) => toProductCardDTO(row, context));
}

/** Products the merchandiser flagged as featured, best sellers first. */
export async function getFeaturedProducts(limit: number): Promise<ProductCardDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);

  return findCards({ where: { isFeatured: true }, orderBy: [{ salesCount: "desc" }, { name: "asc" }], limit });
}

/** Products by units sold. A product that never sold is not a best seller, however short the list. */
export async function getBestSellers(limit: number): Promise<ProductCardDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);

  return findCards({ where: { salesCount: { gt: 0 } }, orderBy: [{ salesCount: "desc" }, { name: "asc" }], limit });
}

/**
 * The most recently published products, newest first. Products inside the new-arrival window
 * (POLICIES.newArrivalDays) are by definition the newest, so they lead the rail and their cards say
 * "New". When fewer than `limit` are that recent the rail continues with the next newest, so it does
 * not disappear from the homepage once the window has passed. Products scheduled for a later
 * publication date are left out.
 */
export async function getNewArrivals(limit: number): Promise<ProductCardDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);

  return findCards({
    where: { publishedAt: { lte: new Date() } },
    orderBy: [{ publishedAt: "desc" }, { name: "asc" }],
    limit,
  });
}

/** Discounted products, deepest discount first. */
export async function getOnSaleProducts(limit: number): Promise<ProductCardDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);

  // "On sale" depends on effective variant prices, which the listing index already resolves.
  const scope = await loadListingScope(null, null);
  const discounted = sortByDiscount(filterListing(scope, { onSale: true })).slice(0, toRailLimit(limit));
  return getProductCardsByIds(discounted.map((product) => product.id));
}

/**
 * Products to show next to `slug`: the same category first, then products sharing a collection or
 * the brand. Never the product itself.
 */
export async function getRelatedProducts(slug: string, limit: number): Promise<ProductCardDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products, CacheTags.collections);
  if (!isValidSlug(slug)) return [];

  const product = await db.product.findFirst({
    where: { ...VISIBLE_PRODUCT_WHERE, slug },
    select: { id: true, categoryId: true, brandId: true, collections: { select: { collectionId: true } } },
  });
  if (!product) return [];

  const collectionIds = product.collections.map((entry) => entry.collectionId);
  const candidates = await db.product.findMany({
    where: {
      AND: [VISIBLE_PRODUCT_WHERE, { id: { not: product.id } }],
      OR: [
        { categoryId: product.categoryId },
        { brandId: product.brandId },
        { collections: { some: { collectionId: { in: collectionIds } } } },
      ],
    },
    select: { id: true, name: true, salesCount: true, categoryId: true },
  });
  const ranked = rankRelatedProducts(
    candidates.map((candidate) => ({ ...candidate, isSameCategory: candidate.categoryId === product.categoryId })),
  );
  return getProductCardsByIds(ranked.slice(0, toRailLimit(limit)).map((candidate) => candidate.id));
}

/** Products of a collection in its curated order; all of them when no limit is given. */
export async function getProductsByCollection(collectionSlug: string, limit?: number): Promise<ProductCardDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products, CacheTags.collections);
  if (!isValidSlug(collectionSlug)) return [];
  cacheTag(CacheTags.collection(collectionSlug));

  const [entries, context] = await Promise.all([
    db.collectionProduct.findMany({
      where: { collection: { slug: collectionSlug }, product: VISIBLE_PRODUCT_WHERE },
      orderBy: [{ position: "asc" }, { productId: "asc" }],
      take: limit === undefined ? undefined : toRailLimit(limit),
      select: { product: { select: productCardSelect } },
    }),
    loadCardContext(),
  ]);
  return entries.map((entry) => toProductCardDTO(entry.product, context));
}
