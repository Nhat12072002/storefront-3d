import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { rollUpCategoryCounts } from "@/domain/catalog/categories";
import { db } from "@/lib/db";
import { CacheTags } from "@/server/cache-tags";
import type { BrandDTO, CategoryDTO, CollectionDTO } from "@/types/catalog";

import { VISIBLE_PRODUCT_WHERE } from "./selects";

// Every list below carries product counts, so it is also tagged with `products`: publishing or
// archiving a product must refresh the counts. Lifetime: see the note in ./context.ts.

/** All categories in menu order. `productCount` includes products of child categories. */
export async function getCategories(): Promise<CategoryDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.categories, CacheTags.products);

  const [rows, productCounts] = await Promise.all([
    db.productCategory.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, slug: true, name: true, description: true, imageUrl: true, position: true, parentId: true },
    }),
    db.product.groupBy({ by: ["categoryId"], where: VISIBLE_PRODUCT_WHERE, _count: { _all: true } }),
  ]);

  const slugById = new Map(rows.map((row) => [row.id, row.slug]));
  const nodes = rows.map((row) => ({
    slug: row.slug,
    parentSlug: row.parentId === null ? null : (slugById.get(row.parentId) ?? null),
  }));
  const directCounts = new Map(
    productCounts.flatMap((entry) => {
      const slug = slugById.get(entry.categoryId);
      return slug === undefined ? [] : [[slug, entry._count._all] as const];
    }),
  );
  const totals = rollUpCategoryCounts(nodes, directCounts);

  return rows.map((row, index) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    imageUrl: row.imageUrl,
    parentSlug: nodes[index]?.parentSlug ?? null,
    position: row.position,
    productCount: totals.get(row.slug) ?? 0,
  }));
}

export async function getCategoryBySlug(slug: string): Promise<CategoryDTO | null> {
  const categories = await getCategories();
  return categories.find((category) => category.slug === slug) ?? null;
}

/** All brands by name, with the number of visible products each one has. */
export async function getBrands(): Promise<BrandDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.brands, CacheTags.products);

  const rows = await db.brand.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      origin: true,
      _count: { select: { products: { where: VISIBLE_PRODUCT_WHERE } } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    origin: row.origin,
    productCount: row._count.products,
  }));
}

/** All collections in merchandising order. */
export async function getCollections(): Promise<CollectionDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.collections, CacheTags.products);

  const rows = await db.collection.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      imageUrl: true,
      isFeatured: true,
      _count: { select: { products: { where: { product: VISIBLE_PRODUCT_WHERE } } } },
    },
  });
  // Expiring one collection's own tag must refresh this list as well.
  if (rows.length > 0) cacheTag(...rows.map((row) => CacheTags.collection(row.slug)));

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    imageUrl: row.imageUrl,
    isFeatured: row.isFeatured,
    productCount: row._count.products,
  }));
}

/** Collections shown on the homepage. */
export async function getFeaturedCollections(): Promise<CollectionDTO[]> {
  const collections = await getCollections();
  return collections.filter((collection) => collection.isFeatured);
}

export async function getCollectionBySlug(slug: string): Promise<CollectionDTO | null> {
  const collections = await getCollections();
  return collections.find((collection) => collection.slug === slug) ?? null;
}
