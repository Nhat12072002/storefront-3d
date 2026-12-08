/**
 * Brand, ProductCategory, Collection and CollectionProduct rows from the authored taxonomy.
 */
import { editorialImage } from "@/config/editorial-images";
import type { Prisma } from "@/generated/prisma/client";

import { BRANDS } from "../brands";
import { CATEGORIES } from "../categories";
import { COLLECTIONS } from "../collections";
import type { SeedProduct } from "../products/types";
import { daysBefore } from "../support/clock";
import { seedId } from "../support/ids";

/** The store opened this many days before the moment of seeding; brands and categories date from then. */
export const STORE_OPENED_DAYS_AGO = 560;

/** Collections were curated after the store opened, a few weeks apart. */
const FIRST_COLLECTION_DAYS_AGO = 400;
const DAYS_BETWEEN_COLLECTIONS = 45;

export function buildBrandRows(now: Date): Prisma.BrandCreateManyInput[] {
  const openedAt = daysBefore(now, STORE_OPENED_DAYS_AGO);
  return BRANDS.map((brand) => ({
    id: seedId("brand", brand.slug),
    slug: brand.slug,
    name: brand.name,
    description: brand.description,
    origin: brand.origin,
    createdAt: openedAt,
    updatedAt: openedAt,
  }));
}

export function buildCategoryRows(now: Date): Prisma.ProductCategoryCreateManyInput[] {
  const openedAt = daysBefore(now, STORE_OPENED_DAYS_AGO);
  return CATEGORIES.map((category, index) => ({
    id: seedId("category", category.slug),
    slug: category.slug,
    name: category.name,
    description: category.description,
    imageUrl: editorialImage(category.image).src,
    position: index,
    parentId: null,
    createdAt: openedAt,
    updatedAt: openedAt,
  }));
}

export function buildCollectionRows(now: Date): Prisma.CollectionCreateManyInput[] {
  return COLLECTIONS.map((collection, index) => {
    const createdAt = daysBefore(now, FIRST_COLLECTION_DAYS_AGO - index * DAYS_BETWEEN_COLLECTIONS);
    return {
      id: seedId("collection", collection.slug),
      slug: collection.slug,
      name: collection.name,
      description: collection.description,
      imageUrl: editorialImage(collection.image).src,
      position: index,
      isFeatured: collection.isFeatured,
      createdAt,
      updatedAt: createdAt,
    };
  });
}

/** Membership rows in the plan's order. Throws when a collection names a product that is not authored. */
export function buildCollectionProductRows(
  products: readonly SeedProduct[],
): Prisma.CollectionProductCreateManyInput[] {
  const knownSlugs = new Set(products.map((product) => product.slug));
  return COLLECTIONS.flatMap((collection) =>
    collection.productSlugs.map((productSlug, position) => {
      if (!knownSlugs.has(productSlug)) {
        throw new Error(`Collection "${collection.slug}" lists "${productSlug}", which is not an authored product.`);
      }
      return {
        collectionId: seedId("collection", collection.slug),
        productId: seedId("product", productSlug),
        position,
      };
    }),
  );
}
