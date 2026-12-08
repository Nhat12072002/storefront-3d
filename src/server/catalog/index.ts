import "server-only";

/**
 * Catalog service: the read side of the store.
 *
 * Every function is async, returns DTOs from src/types/catalog.ts, reads through `"use cache"` with
 * tags from src/server/cache-tags.ts, and only ever returns ACTIVE products. Pages call these with
 * plain values (resolve `params` / `searchParams` first); mutations expire `productTags(slug)`.
 */
export { POPULAR_SEARCHES } from "@/domain/catalog/search";

export { listProducts } from "./listing";
export {
  getAllProductSlugs,
  getComparisonProducts,
  getProductBySlug,
  getProductCardsByIds,
  getProductCardsBySlugs,
} from "./products";
export {
  getBestSellers,
  getFeaturedProducts,
  getNewArrivals,
  getOnSaleProducts,
  getProductsByCollection,
  getRelatedProducts,
} from "./rails";
export { searchSuggestions } from "./search";
export {
  getBrands,
  getCategories,
  getCategoryBySlug,
  getCollectionBySlug,
  getCollections,
  getFeaturedCollections,
} from "./taxonomy";
