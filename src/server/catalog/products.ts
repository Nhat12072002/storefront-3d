import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { MAX_COMPARISON_PRODUCTS } from "@/domain/catalog/merchandising";
import { db } from "@/lib/db";
import { isValidSlug } from "@/lib/validation/listing";
import { CacheTags } from "@/server/cache-tags";
import type { ProductCardDTO, ProductDetailDTO } from "@/types/catalog";

import { loadCardContext } from "./context";
import { toProductCardDTO, toProductDetailDTO } from "./mappers";
import { VISIBLE_PRODUCT_WHERE, productCardSelect, productDetailSelect } from "./selects";

// Lifetime of every read below: see the note in ./context.ts.

/** Rows in the order of `keys`; a key without a row is skipped. */
function orderByKeys<TRow>(keys: readonly string[], rows: readonly TRow[], keyOf: (row: TRow) => string): TRow[] {
  const rowsByKey = new Map(rows.map((row) => [keyOf(row), row]));
  return keys.flatMap((key) => {
    const row = rowsByKey.get(key);
    return row ? [row] : [];
  });
}

/** One product for its detail page, or null when it does not exist or is not published. */
export async function getProductBySlug(slug: string): Promise<ProductDetailDTO | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);
  // A junk path segment cannot name a product, and it must not become a cache tag either.
  if (!isValidSlug(slug)) return null;
  cacheTag(CacheTags.product(slug));

  const row = await db.product.findFirst({
    where: { ...VISIBLE_PRODUCT_WHERE, slug },
    select: productDetailSelect,
  });
  return row ? toProductDetailDTO(row, await loadCardContext()) : null;
}

/** Cards in the order of `ids`. Unknown, unpublished and repeated ids are skipped. */
export async function getProductCardsByIds(ids: string[]): Promise<ProductCardDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);

  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return [];
  const [rows, context] = await Promise.all([
    db.product.findMany({ where: { ...VISIBLE_PRODUCT_WHERE, id: { in: wanted } }, select: productCardSelect }),
    loadCardContext(),
  ]);
  return orderByKeys(wanted, rows, (row) => row.id).map((row) => toProductCardDTO(row, context));
}

/** Cards in the order of `slugs`. Unknown, unpublished and repeated slugs are skipped. */
export async function getProductCardsBySlugs(slugs: string[]): Promise<ProductCardDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);

  const wanted = [...new Set(slugs)].filter(isValidSlug);
  if (wanted.length === 0) return [];
  const [rows, context] = await Promise.all([
    db.product.findMany({ where: { ...VISIBLE_PRODUCT_WHERE, slug: { in: wanted } }, select: productCardSelect }),
    loadCardContext(),
  ]);
  return orderByKeys(wanted, rows, (row) => row.slug).map((row) => toProductCardDTO(row, context));
}

/** Full details of up to MAX_COMPARISON_PRODUCTS products, in the order of `slugs`. */
export async function getComparisonProducts(slugs: string[]): Promise<ProductDetailDTO[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);

  const wanted = [...new Set(slugs)].filter(isValidSlug).slice(0, MAX_COMPARISON_PRODUCTS);
  if (wanted.length === 0) return [];
  const [rows, context] = await Promise.all([
    db.product.findMany({ where: { ...VISIBLE_PRODUCT_WHERE, slug: { in: wanted } }, select: productDetailSelect }),
    loadCardContext(),
  ]);
  return orderByKeys(wanted, rows, (row) => row.slug).map((row) => toProductDetailDTO(row, context));
}

/** Slugs of every visible product, for generateStaticParams and the sitemap. */
export async function getAllProductSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);

  const rows = await db.product.findMany({
    where: VISIBLE_PRODUCT_WHERE,
    orderBy: { slug: "asc" },
    select: { slug: true },
  });
  return rows.map((row) => row.slug);
}
