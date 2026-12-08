/**
 * Facets for a product listing.
 *
 * Counting rule: the count of an option is the number of products that would match if the option
 * were selected in its group while every OTHER active filter stays applied. In other words each
 * group ignores its own filter, so picking "Walnut" does not zero out the other colours.
 *
 * The option lists come from the listing's scope (search + collection, and the category for every
 * group but the category group itself) rather than from the filtered result, so options do not
 * disappear while the visitor toggles filters: they stay listed with a count of 0.
 */
import type { Money } from "@/lib/money";
import type { FacetOption, ProductFacets } from "@/types/catalog";

import {
  getMatchingVariants,
  type FacetGroup,
  type ListingFilters,
  type ListingProduct,
  type ListingVariant,
} from "./listing";

/** A category the facet may list, in display (menu) order. */
export interface FacetCategory {
  slug: string;
  name: string;
}

type OptionKeys = (product: ListingProduct, matchingVariants: ListingVariant[]) => Iterable<string>;

const SORT_LOCALE = "en";

/** Number of matching products per option key, with the group's own filter left out. */
function countProducts(
  products: readonly ListingProduct[],
  filters: ListingFilters,
  group: FacetGroup,
  keysOf: OptionKeys,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const product of products) {
    const matchingVariants = getMatchingVariants(product, filters, group);
    if (matchingVariants.length === 0) continue;
    for (const key of new Set(keysOf(product, matchingVariants))) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

function byLabel(a: FacetOption, b: FacetOption): number {
  return a.label.localeCompare(b.label, SORT_LOCALE, { numeric: true });
}

function categoryOptions(
  scope: readonly ListingProduct[],
  filters: ListingFilters,
  categories: readonly FacetCategory[],
): FacetOption[] {
  const present = new Set(scope.flatMap((product) => product.categorySlugs));
  const counts = countProducts(scope, filters, "category", (product) => product.categorySlugs);
  return categories
    .filter((category) => present.has(category.slug))
    .map((category) => ({ value: category.slug, label: category.name, count: counts.get(category.slug) ?? 0 }));
}

function brandOptions(pool: readonly ListingProduct[], filters: ListingFilters): FacetOption[] {
  const names = new Map(pool.map((product) => [product.brand.slug, product.brand.name]));
  const counts = countProducts(pool, filters, "brands", (product) => [product.brand.slug]);
  return [...names].map(([slug, name]) => ({ value: slug, label: name, count: counts.get(slug) ?? 0 })).sort(byLabel);
}

function colorOptions(pool: readonly ListingProduct[], filters: ListingFilters): FacetOption[] {
  const swatches = new Map<string, { name: string; hex: string }>();
  for (const variant of pool.flatMap((product) => product.variants)) {
    if (!swatches.has(variant.colorKey)) swatches.set(variant.colorKey, { name: variant.colorName, hex: variant.colorHex });
  }
  const counts = countProducts(pool, filters, "colors", (_product, variants) =>
    variants.map((variant) => variant.colorKey),
  );
  return [...swatches]
    .map(([key, swatch]) => ({ value: key, label: swatch.name, count: counts.get(key) ?? 0, hex: swatch.hex }))
    .sort(byLabel);
}

function sizesOf(variants: readonly ListingVariant[]): string[] {
  return variants.flatMap((variant) => (variant.size === null ? [] : [variant.size]));
}

function sizeOptions(pool: readonly ListingProduct[], filters: ListingFilters): FacetOption[] {
  const sizes = new Set(pool.flatMap((product) => sizesOf(product.variants)));
  const counts = countProducts(pool, filters, "sizes", (_product, variants) => sizesOf(variants));
  return [...sizes].map((size) => ({ value: size, label: size, count: counts.get(size) ?? 0 })).sort(byLabel);
}

/** Lowest and highest effective variant price; both 0 when there is nothing to price. */
export function getPriceRange(products: readonly ListingProduct[]): { min: Money; max: Money } {
  const prices = products.flatMap((product) => product.variants.map((variant) => variant.price));
  if (prices.length === 0) return { min: 0, max: 0 };
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/**
 * @param scope products matching the listing's search and collection, before any other filter
 * @param filters every active filter, including the category
 * @param categories all categories in display order
 */
export function computeFacets(
  scope: readonly ListingProduct[],
  filters: ListingFilters,
  categories: readonly FacetCategory[],
): ProductFacets {
  const category = filters.category;
  const pool = category ? scope.filter((product) => product.categorySlugs.includes(category)) : scope;
  return {
    categories: categoryOptions(scope, filters, categories),
    brands: brandOptions(pool, filters),
    colors: colorOptions(pool, filters),
    sizes: sizeOptions(pool, filters),
    // The slider bounds describe the page (category, collection, search), not the current filters.
    priceRange: getPriceRange(pool),
  };
}
