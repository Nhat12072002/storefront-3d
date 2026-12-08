import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { computeFacets } from "@/domain/catalog/facets";
import { filterListing, paginate, sortListing } from "@/domain/catalog/listing";
import { normalizeSearchQuery } from "@/domain/catalog/search";
import { isValidSlug, normalizeProductListQuery, type NormalizedProductListQuery } from "@/lib/validation/listing";
import { CacheTags } from "@/server/cache-tags";
import type { ProductListQuery, ProductListResult } from "@/types/catalog";

import { loadListingScope } from "./listing-scope";
import { getProductCardsByIds } from "./products";
import { getCategories } from "./taxonomy";

/** Lifetime: see the note in ./context.ts. */
async function listNormalizedProducts(query: NormalizedProductListQuery): Promise<ProductListResult> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products, CacheTags.categories);
  // An invalid collection slug matches nothing (see loadListingScope) and is not worth a tag.
  if (query.collection !== undefined && isValidSlug(query.collection)) {
    cacheTag(CacheTags.collections, CacheTags.collection(query.collection));
  }

  const [scope, categories] = await Promise.all([
    loadListingScope(query.q ?? null, query.collection ?? null),
    getCategories(),
  ]);
  const matches = sortListing(filterListing(scope, query), query.sort, {
    searchQuery: query.q,
    isCollection: query.collection !== undefined,
  });
  const page = paginate(matches, query.page, query.pageSize);

  return {
    items: await getProductCardsByIds(page.items.map((product) => product.id)),
    total: page.total,
    page: page.page,
    pageSize: page.pageSize,
    pageCount: page.pageCount,
    facets: computeFacets(scope, query, categories),
  };
}

/**
 * Products for /shop, a category, a collection or a search, with facets for the filter panel.
 *
 * The query is normalised before it reaches the cached function, because the arguments are the
 * cache key: `{ brands: ["sotto", "okuri"] }` and `{ brands: ["okuri", "sotto"], page: 1 }` must hit
 * the same entry. The search text is lowercased for the same reason; matching ignores case anyway.
 *
 * With the default sort a search is ordered by relevance and a collection by its curated order.
 * A page number past the end returns the last page.
 */
export async function listProducts(query: ProductListQuery): Promise<ProductListResult> {
  const normalized = normalizeProductListQuery(query);
  return listNormalizedProducts(
    normalized.q === undefined ? normalized : { ...normalized, q: normalizeSearchQuery(normalized.q) },
  );
}
