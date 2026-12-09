/**
 * The "active filter" chips above a listing: one chip per value in force, each with the href that
 * removes it. Pure function, labels come from the facets so a chip says "Walnut", not "walnut".
 */
import { formatMoney } from "@/lib/money";
import type { FacetOption, ProductFacets, ProductListQuery } from "@/types/catalog";

import { listingHref, toggleValue, type ListingScope } from "./listing-url";

export interface ActiveFilterChip {
  key: string;
  /** Group name for screen readers ("Brand"). */
  group: string;
  label: string;
  /** Colour chips carry their swatch. */
  hex?: string;
  /** Listing without this value, back on page 1. */
  href: string;
}

type ListKey = "brands" | "colors" | "sizes";

const LIST_GROUPS: ReadonlyArray<{ key: ListKey; group: string; facet: keyof Pick<ProductFacets, ListKey> }> = [
  { key: "brands", group: "Brand", facet: "brands" },
  { key: "colors", group: "Colour", facet: "colors" },
  { key: "sizes", group: "Size", facet: "sizes" },
];

function findOption(options: readonly FacetOption[], value: string): FacetOption | undefined {
  return options.find((option) => option.value === value);
}

/** "$100 – $500", "From $100" or "Up to $500". */
export function formatPriceRange(minPrice: number | undefined, maxPrice: number | undefined): string {
  if (minPrice !== undefined && maxPrice !== undefined) return `${formatMoney(minPrice)} – ${formatMoney(maxPrice)}`;
  if (minPrice !== undefined) return `From ${formatMoney(minPrice)}`;
  return `Up to ${formatMoney(maxPrice ?? 0)}`;
}

function listChips(scope: ListingScope, query: ProductListQuery, facets: ProductFacets): ActiveFilterChip[] {
  return LIST_GROUPS.flatMap(({ key, group, facet }) =>
    (query[key] ?? []).map((value) => {
      const option = findOption(facets[facet], value);
      return {
        key: `${key}:${value}`,
        group,
        label: option?.label ?? value,
        hex: option?.hex,
        href: listingHref(scope, { ...query, [key]: toggleValue(query[key], value), page: undefined }),
      };
    }),
  );
}

function scalarChips(scope: ListingScope, query: ProductListQuery): ActiveFilterChip[] {
  const without = (patch: Partial<ProductListQuery>) => listingHref(scope, { ...query, ...patch, page: undefined });
  const chips: ActiveFilterChip[] = [];
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    chips.push({
      key: "price",
      group: "Price",
      label: formatPriceRange(query.minPrice, query.maxPrice),
      href: without({ minPrice: undefined, maxPrice: undefined }),
    });
  }
  if (query.minRating !== undefined) {
    chips.push({ key: "rating", group: "Rating", label: `${query.minRating} stars and up`, href: without({ minRating: undefined }) });
  }
  if (query.inStock) chips.push({ key: "stock", group: "Availability", label: "In stock", href: without({ inStock: undefined }) });
  if (query.onSale) chips.push({ key: "sale", group: "Price", label: "On sale", href: without({ onSale: undefined }) });
  // A search term carried into a category page (from the search facets) can be dropped like a filter.
  if (query.q && scope.kind !== "search") {
    chips.push({ key: "q", group: "Search", label: `“${query.q}”`, href: without({ q: undefined }) });
  }
  return chips;
}

export function activeFilterChips(
  scope: ListingScope,
  query: ProductListQuery,
  facets: ProductFacets,
): ActiveFilterChip[] {
  return [...listChips(scope, query, facets), ...scalarChips(scope, query)];
}

/** Href that keeps the scope, the search text and the sort but drops every filter. */
export function clearFiltersHref(scope: ListingScope, query: ProductListQuery): string {
  return listingHref(scope, { q: scope.kind === "search" ? query.q : undefined, sort: query.sort });
}
