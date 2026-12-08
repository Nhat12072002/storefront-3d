/**
 * URL helpers of the listing pages. The URL is the state of a listing: every filter, the sort and
 * the page live in the query string, so a filtered view can be shared, bookmarked and reloaded.
 * Links are built with routes.* + listingSearchParams() and parsed back by
 * src/lib/validation/listing.ts. Pure functions: safe on the server and in the browser.
 */
import { listingSearchParams, routes } from "@/config/routes";
import { assertNever } from "@/lib/utils";
import type { ProductListQuery } from "@/types/catalog";

/** Which listing a page shows. Category and collection are path segments, not query parameters. */
export type ListingScope =
  | { kind: "shop" }
  | { kind: "category"; slug: string }
  | { kind: "collection"; slug: string }
  | { kind: "search" };

/** The filters a shopper can set on a listing (everything but scope, sort and page). */
export type FilterSelection = Pick<
  ProductListQuery,
  "brands" | "colors" | "sizes" | "minPrice" | "maxPrice" | "minRating" | "inStock" | "onSale"
>;

export const EMPTY_SELECTION: FilterSelection = {};

/** Id of the results region: pagination jumps here instead of the top of the page. */
export const RESULTS_ANCHOR_ID = "results";

export function listingPath(scope: ListingScope): string {
  switch (scope.kind) {
    case "shop":
      return routes.shop();
    case "category":
      return routes.category(scope.slug);
    case "collection":
      return routes.collection(scope.slug);
    case "search":
      return routes.search();
    default:
      return assertNever(scope, "Unknown listing scope");
  }
}

/** Href of a listing state. `query.category` and `query.collection` are ignored (they are the path). */
export function listingHref(scope: ListingScope, query: ProductListQuery): string {
  return `${listingPath(scope)}${listingSearchParams(query)}`;
}

/** The filter part of a query. */
export function selectionOf(query: ProductListQuery): FilterSelection {
  return {
    brands: query.brands,
    colors: query.colors,
    sizes: query.sizes,
    minPrice: query.minPrice,
    maxPrice: query.maxPrice,
    minRating: query.minRating,
    inStock: query.inStock,
    onSale: query.onSale,
  };
}

/** Replaces the filters of a query. A new filter set always starts again on page 1. */
export function withSelection(query: ProductListQuery, selection: FilterSelection): ProductListQuery {
  return { q: query.q, sort: query.sort, ...selection, page: undefined };
}

/** Number of filter values in force (each brand, colour and size counts once; a price range once). */
export function countSelection(selection: FilterSelection): number {
  const lists = (selection.brands?.length ?? 0) + (selection.colors?.length ?? 0) + (selection.sizes?.length ?? 0);
  const hasPrice = selection.minPrice !== undefined || selection.maxPrice !== undefined;
  return (
    lists +
    Number(hasPrice) +
    Number(selection.minRating !== undefined) +
    Number(selection.inStock === true) +
    Number(selection.onSale === true)
  );
}

/** Adds the value when absent, removes it when present. An empty list becomes undefined. */
export function toggleValue(list: readonly string[] | undefined, value: string): string[] | undefined {
  const current = list ?? [];
  const next = current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value];
  return next.length > 0 ? next : undefined;
}

function sorted(list: readonly string[] | undefined): string[] | undefined {
  return list ? [...list].sort() : undefined;
}

/** True when two selections set the same filters (order of list values ignored). */
export function isSameSelection(a: FilterSelection, b: FilterSelection): boolean {
  const canonical = (selection: FilterSelection) =>
    listingSearchParams({
      ...selection,
      brands: sorted(selection.brands),
      colors: sorted(selection.colors),
      sizes: sorted(selection.sizes),
    });
  return canonical(a) === canonical(b);
}
