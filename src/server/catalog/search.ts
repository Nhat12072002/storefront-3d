import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { ListingProduct } from "@/domain/catalog/listing";
import {
  buildTermCompletions,
  matchesAnyWordPrefix,
  normalizeSearchQuery,
  rankSearchResults,
  tokenizeSearchQuery,
  type CompletionSource,
} from "@/domain/catalog/search";
import { CacheTags } from "@/server/cache-tags";
import type { SearchSuggestionsDTO } from "@/types/catalog";

import { loadListingScope } from "./listing-scope";
import { getProductCardsByIds } from "./products";
import { getBrands, getCategories } from "./taxonomy";

const PRODUCT_SUGGESTION_LIMIT = 5;
const TERM_SUGGESTION_LIMIT = 5;
const TAXONOMY_SUGGESTION_LIMIT = 4;

interface TaxonomyEntry {
  slug: string;
  name: string;
  productCount: number;
}

/** Categories or brands named by a word of the query, skipping the ones with nothing to show. */
function suggestTaxonomy(entries: readonly TaxonomyEntry[], query: string): Array<{ slug: string; name: string }> {
  return entries
    .filter((entry) => entry.productCount > 0 && matchesAnyWordPrefix(entry.name, query))
    .slice(0, TAXONOMY_SUGGESTION_LIMIT)
    .map((entry) => ({ slug: entry.slug, name: entry.name }));
}

function toCompletionSource(product: ListingProduct): CompletionSource {
  return {
    name: product.name,
    brandName: product.brand.name,
    categoryName: product.categoryName,
    tags: product.tags,
    colorNames: [...new Set(product.variants.map((variant) => variant.colorName))],
    salesCount: product.salesCount,
  };
}

/** Lifetime: see the note in ./context.ts. */
async function suggestForQuery(query: string): Promise<SearchSuggestionsDTO> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products, CacheTags.categories, CacheTags.brands);

  const [matches, categories, brands] = await Promise.all([
    loadListingScope(query, null),
    getCategories(),
    getBrands(),
  ]);
  const topProductIds = rankSearchResults(matches, query)
    .slice(0, PRODUCT_SUGGESTION_LIMIT)
    .map((product) => product.id);

  return {
    products: await getProductCardsByIds(topProductIds),
    categories: suggestTaxonomy(categories, query),
    brands: suggestTaxonomy(brands, query),
    terms: buildTermCompletions(query, matches.map(toCompletionSource), TERM_SUGGESTION_LIMIT),
  };
}

/**
 * Suggestions for the search overlay: the five best products, matching categories and brands, and
 * up to five ways to complete the query. An empty query gives an empty result.
 *
 * The query is normalised first so "Sotto", "sotto " and "SOTTO" share one cache entry.
 */
export async function searchSuggestions(q: string): Promise<SearchSuggestionsDTO> {
  const query = normalizeSearchQuery(q);
  if (tokenizeSearchQuery(query).length === 0) {
    return { products: [], categories: [], brands: [], terms: [] };
  }
  return suggestForQuery(query);
}
