import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { buildCategoryPaths } from "@/domain/catalog/categories";
import type { ListingProduct } from "@/domain/catalog/listing";
import { tokenizeSearchQuery } from "@/domain/catalog/search";
import { db } from "@/lib/db";
import { isValidSlug } from "@/lib/validation/listing";
import { CacheTags } from "@/server/cache-tags";

import { toListingProduct } from "./mappers";
import { VISIBLE_PRODUCT_WHERE, listingProductSelect } from "./selects";
import { getCategories } from "./taxonomy";

/**
 * The listing index: the filterable facts of every visible product in a scope.
 *
 * The database narrows the scope (free-text search, collection); the facet filters, the facet
 * counts and the sort are then applied in memory by src/domain/catalog. Two reasons:
 *  - Several rules cannot be written as one portable Prisma query: the effective price compares a
 *    variant column with a product column, the cheapest-variant sort aggregates over variants, and
 *    each facet needs its own count with one filter group left out.
 *  - The scope depends only on the search text and the collection, so one cached entry serves every
 *    filter, sort and page of /shop and of each category page.
 * The index holds a few short fields per variant. That is fine for a catalog of some thousands of
 * products; beyond that the same rules belong in a search engine fed from this table.
 *
 * @param searchQuery normalised search text, or null when the listing is not a search
 * @param collectionSlug collection the listing is limited to, or null
 */
export async function loadListingScope(
  searchQuery: string | null,
  collectionSlug: string | null,
): Promise<ListingProduct[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products, CacheTags.categories);
  if (collectionSlug !== null) {
    // A junk path segment names no collection, and it must not become a cache tag either.
    if (!isValidSlug(collectionSlug)) return [];
    cacheTag(CacheTags.collections, CacheTags.collection(collectionSlug));
  }

  const tokens = searchQuery === null ? [] : tokenizeSearchQuery(searchQuery);
  // A search made only of punctuation has nothing to match; it must not fall back to "everything".
  if (searchQuery !== null && tokens.length === 0) return [];

  const [rows, categories] = await Promise.all([
    db.product.findMany({
      where: {
        ...VISIBLE_PRODUCT_WHERE,
        // searchText and the tokens are both lowercase, so `contains` (LIKE '%token%') matches the same
        // rows on SQLite, where LIKE ignores ASCII case, and on PostgreSQL, where it does not.
        AND: tokens.map((token) => ({ searchText: { contains: token } })),
        ...(collectionSlug !== null && { collections: { some: { collection: { slug: collectionSlug } } } }),
      },
      select: listingProductSelect,
    }),
    getCategories(),
  ]);

  const categoryPaths = buildCategoryPaths(categories);
  return rows.map((row) =>
    toListingProduct(row, categoryPaths.get(row.category.slug) ?? [row.category.slug], collectionSlug),
  );
}
