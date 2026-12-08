/**
 * Listing rules: which products a set of filters keeps, and in what order they are shown.
 *
 * Filters come in two kinds. Product-level filters (category, brand, rating) test the product.
 * Variant-level filters (colour, size, price, stock, sale) must all hold for the SAME variant:
 * "walnut + in stock" means a walnut variant that is in stock, not a walnut variant next to an
 * in-stock variant of another colour.
 */
import { discountPercent, type Money } from "@/lib/money";
import { assertNever } from "@/lib/utils";
import type { ProductSort } from "@/types/catalog";

import { rankSearchResults } from "./search";

/** The filterable facts of one variant. */
export interface ListingVariant {
  colorKey: string;
  colorName: string;
  colorHex: string;
  size: string | null;
  /** Effective price. */
  price: Money;
  /** Effective original price when discounted, else null. */
  compareAtPrice: Money | null;
  /** Units are available now (in stock or low stock; backorder does not count). */
  isInStock: boolean;
}

/** The filterable and sortable facts of one product. */
export interface ListingProduct {
  id: string;
  name: string;
  brand: { slug: string; name: string };
  /** Slug of the product's category followed by its ancestors, nearest first. */
  categorySlugs: string[];
  categoryName: string;
  tags: string[];
  ratingAverage: number;
  ratingCount: number;
  salesCount: number;
  isFeatured: boolean;
  /** Milliseconds since the epoch, or null when never published. */
  publishedAt: number | null;
  /** Position inside the collection the listing is scoped to, or null outside a collection. */
  collectionPosition: number | null;
  variants: ListingVariant[];
}

export interface ListingFilters {
  category?: string;
  brands?: readonly string[];
  colors?: readonly string[];
  sizes?: readonly string[];
  minPrice?: Money;
  maxPrice?: Money;
  minRating?: number;
  inStock?: boolean;
  onSale?: boolean;
}

/** Filter groups that have a facet. Facet counts ignore the filter of their own group. */
export type FacetGroup = "category" | "brands" | "colors" | "sizes";

export interface SortContext {
  /** Present when the listing is a search: the default sort then means relevance. */
  searchQuery?: string;
  /** True when the listing is one collection: the default sort then follows the curated order. */
  isCollection?: boolean;
}

export interface Page<TItem> {
  items: TItem[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

type Comparator = (a: ListingProduct, b: ListingProduct) => number;

const SORT_LOCALE = "en";

/** An empty selection means "no filter on this group". */
function isSelected(selection: readonly string[] | undefined, value: string | null): boolean {
  if (selection === undefined || selection.length === 0) return true;
  return value !== null && selection.includes(value);
}

function passesProductFilters(product: ListingProduct, filters: ListingFilters, ignored?: FacetGroup): boolean {
  if (ignored !== "category" && filters.category && !product.categorySlugs.includes(filters.category)) return false;
  if (ignored !== "brands" && !isSelected(filters.brands, product.brand.slug)) return false;
  return filters.minRating === undefined || product.ratingAverage >= filters.minRating;
}

function passesVariantFilters(variant: ListingVariant, filters: ListingFilters, ignored?: FacetGroup): boolean {
  if (ignored !== "colors" && !isSelected(filters.colors, variant.colorKey)) return false;
  if (ignored !== "sizes" && !isSelected(filters.sizes, variant.size)) return false;
  if (filters.minPrice !== undefined && variant.price < filters.minPrice) return false;
  if (filters.maxPrice !== undefined && variant.price > filters.maxPrice) return false;
  if (filters.inStock && !variant.isInStock) return false;
  return !filters.onSale || variant.compareAtPrice !== null;
}

/**
 * Variants of a product that satisfy the filters, or none when the product itself is filtered out.
 * `ignored` leaves one facet group out, which is how facet counts are computed.
 */
export function getMatchingVariants(
  product: ListingProduct,
  filters: ListingFilters,
  ignored?: FacetGroup,
): ListingVariant[] {
  if (!passesProductFilters(product, filters, ignored)) return [];
  return product.variants.filter((variant) => passesVariantFilters(variant, filters, ignored));
}

export function filterListing(products: readonly ListingProduct[], filters: ListingFilters): ListingProduct[] {
  return products.filter((product) => getMatchingVariants(product, filters).length > 0);
}

/** The price a card shows: the cheapest variant. Zero for a product without variants. */
export function getLowestPrice(product: ListingProduct): Money {
  return product.variants.length === 0 ? 0 : Math.min(...product.variants.map((variant) => variant.price));
}

/** Largest whole-percent discount among the variants, or 0 when nothing is discounted. */
export function getBestDiscountPercent(product: ListingProduct): number {
  return Math.max(0, ...product.variants.map((variant) => discountPercent(variant.price, variant.compareAtPrice) ?? 0));
}

const byName: Comparator = (a, b) => a.name.localeCompare(b.name, SORT_LOCALE) || a.id.localeCompare(b.id, SORT_LOCALE);
const bySales: Comparator = (a, b) => b.salesCount - a.salesCount;
const byFeatured: Comparator = (a, b) => Number(b.isFeatured) - Number(a.isFeatured);
const byNewest: Comparator = (a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0);
const byPriceAscending: Comparator = (a, b) => getLowestPrice(a) - getLowestPrice(b);
const byPriceDescending: Comparator = (a, b) => getLowestPrice(b) - getLowestPrice(a);
const byRating: Comparator = (a, b) => b.ratingAverage - a.ratingAverage || b.ratingCount - a.ratingCount;
const byDiscount: Comparator = (a, b) => getBestDiscountPercent(b) - getBestDiscountPercent(a);
const byCollectionPosition: Comparator = (a, b) =>
  (a.collectionPosition ?? Number.MAX_SAFE_INTEGER) - (b.collectionPosition ?? Number.MAX_SAFE_INTEGER);

/** Every sort ends with the name so equal products keep a stable order across pages. */
function sortBy(products: readonly ListingProduct[], ...comparators: Comparator[]): ListingProduct[] {
  const chain = [...comparators, byName];
  return [...products].sort((a, b) => {
    for (const compare of chain) {
      const result = compare(a, b);
      if (result !== 0) return result;
    }
    return 0;
  });
}

function sortFeatured(products: readonly ListingProduct[], context: SortContext): ListingProduct[] {
  if (context.searchQuery) return rankSearchResults(products, context.searchQuery);
  if (context.isCollection) return sortBy(products, byCollectionPosition);
  return sortBy(products, byFeatured, bySales);
}

export function sortListing(
  products: readonly ListingProduct[],
  sort: ProductSort,
  context: SortContext = {},
): ListingProduct[] {
  switch (sort) {
    case "featured":
      return sortFeatured(products, context);
    case "newest":
      return sortBy(products, byNewest);
    case "price-asc":
      return sortBy(products, byPriceAscending);
    case "price-desc":
      return sortBy(products, byPriceDescending);
    case "rating":
      return sortBy(products, byRating);
    case "best-selling":
      return sortBy(products, bySales);
    default:
      return assertNever(sort, "Unknown product sort");
  }
}

/** Deepest discount first, then units sold: the order of the "On sale" rail. */
export function sortByDiscount(products: readonly ListingProduct[]): ListingProduct[] {
  return sortBy(products, byDiscount, bySales);
}

/** A page beyond the last one is clamped to the last one, so a stale link still shows products. */
export function paginate<TItem>(items: readonly TItem[], page: number, pageSize: number): Page<TItem> {
  const total = items.length;
  const pageCount = Math.ceil(total / pageSize);
  const currentPage = Math.min(Math.max(1, page), Math.max(1, pageCount));
  const start = (currentPage - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total, page: currentPage, pageSize, pageCount };
}
