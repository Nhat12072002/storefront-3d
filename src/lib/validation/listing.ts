/**
 * Listing URL parsing: the inverse of listingSearchParams() in src/config/routes.ts.
 *
 * The result is a normalised query: arrays are sorted and de-duplicated, numbers are clamped,
 * defaults are filled in and keys always appear in the same order. Two URLs that mean the same
 * listing therefore produce the same object, and the same cache key in src/server/catalog.
 * Unknown or malformed values are dropped, never thrown: a hand-edited URL still renders a page.
 *
 * Also home to the query schema of the search suggestion endpoint, which shares the search limits.
 */
import { z } from "zod";

import { MAX_RATING, MIN_RATING } from "@/domain/catalog/rating";
import { SEARCH_QUERY_MAX_LENGTH } from "@/domain/catalog/search";
import { clamp } from "@/lib/utils";
import { DEFAULT_PAGE_SIZE, PRODUCT_SORTS, type ProductListQuery, type ProductSort } from "@/types/catalog";

/** Raw `searchParams` of a page, as Next.js provides them once awaited. */
export type ListingSearchParams = Record<string, string | string[] | undefined>;

/** Parts of the query that come from the route itself (a path segment), not from the query string. */
export interface FixedListingScope {
  category?: string;
  collection?: string;
  q?: string;
}

/** A query after normalisation: sort, page and page size are always present. */
export interface NormalizedProductListQuery extends ProductListQuery {
  sort: ProductSort;
  page: number;
  pageSize: number;
}

export const DEFAULT_SORT: ProductSort = "featured";
export const MAX_PAGE = 500;
export const MAX_PAGE_SIZE = 48;

const MAX_FILTER_VALUES = 24;
const MAX_FILTER_VALUE_LENGTH = 48;
const MAX_SLUG_LENGTH = 80;
/** Upper bound for a price filter: one million currency units. */
const MAX_PRICE_CENTS = 100_000_000;
const CENTS_PER_UNIT = 100;
const LIST_SEPARATOR = ",";
const FLAG_ON = "1";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PRICE_PATTERN = /^\d{1,7}(\.\d{1,2})?$/;
const INTEGER_PATTERN = /^\d{1,6}$/;
const WHITESPACE_RUN = /\s+/g;

/** Slugs as slugify() writes them. Lets services reject a junk path segment before it reaches the database. */
export function isValidSlug(value: string): boolean {
  return value.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(value);
}

/**
 * Query string of GET /api/search/suggest. A longer query is rejected rather than cut short, so the
 * overlay never shows suggestions for text the visitor did not type.
 */
export const searchSuggestQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(SEARCH_QUERY_MAX_LENGTH, `Search for ${SEARCH_QUERY_MAX_LENGTH} characters or fewer`),
});

/** A repeated parameter (?sort=a&sort=b) is not something our links produce: the first value wins. */
function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseList(value: string | undefined): string[] | undefined {
  return value === undefined ? undefined : value.split(LIST_SEPARATOR);
}

/** "349" or "349.50" in whole currency units to cents. */
function parsePrice(value: string | undefined): number | undefined {
  const text = value?.trim();
  if (text === undefined || !PRICE_PATTERN.test(text)) return undefined;
  return Math.round(Number(text) * CENTS_PER_UNIT);
}

function parseInteger(value: string | undefined): number | undefined {
  const text = value?.trim();
  if (text === undefined || !INTEGER_PATTERN.test(text)) return undefined;
  return Number(text);
}

function parseSort(value: string | undefined): ProductSort | undefined {
  return PRODUCT_SORTS.find((sort) => sort === value);
}

function normalizeText(value: string | undefined, maxLength: number): string | undefined {
  const text = value?.replace(WHITESPACE_RUN, " ").trim().slice(0, maxLength).trim();
  return text ? text : undefined;
}

function normalizeList(
  values: readonly string[] | undefined,
  isValid: (value: string) => boolean,
): string[] | undefined {
  if (!values) return undefined;
  const cleaned = values.map((value) => value.trim()).filter(isValid);
  // Plain code-unit order: the same on every machine, unlike a locale-aware sort.
  const unique = [...new Set(cleaned)].sort().slice(0, MAX_FILTER_VALUES);
  return unique.length > 0 ? unique : undefined;
}

/** Brand slugs and colour keys. */
function normalizeKeys(values: readonly string[] | undefined): string[] | undefined {
  return normalizeList(
    values?.map((value) => value.toLowerCase()),
    (value) => value.length <= MAX_FILTER_VALUE_LENGTH && SLUG_PATTERN.test(value),
  );
}

/** Sizes are display strings ("6.5 in"). One holding the list separator could not survive a URL round trip. */
function normalizeSizes(values: readonly string[] | undefined): string[] | undefined {
  return normalizeList(
    values,
    (value) => value.length > 0 && value.length <= MAX_FILTER_VALUE_LENGTH && !value.includes(LIST_SEPARATOR),
  );
}

function normalizePrice(value: number | undefined): number | undefined {
  return value !== undefined && Number.isInteger(value) && value >= 0 && value <= MAX_PRICE_CENTS ? value : undefined;
}

/** A range whose minimum is above its maximum is contradictory, so both ends are dropped. */
function normalizePriceRange(
  minPrice: number | undefined,
  maxPrice: number | undefined,
): { minPrice?: number; maxPrice?: number } {
  const min = normalizePrice(minPrice);
  const max = normalizePrice(maxPrice);
  if (min !== undefined && max !== undefined && min > max) return {};
  return { ...(min !== undefined && { minPrice: min }), ...(max !== undefined && { maxPrice: max }) };
}

function normalizeRating(value: number | undefined): number | undefined {
  return value !== undefined && Number.isInteger(value) && value >= MIN_RATING && value <= MAX_RATING
    ? value
    : undefined;
}

function normalizeCount(value: number | undefined, fallback: number, max: number): number {
  return value !== undefined && Number.isInteger(value) ? clamp(value, 1, max) : fallback;
}

/**
 * Bring any query into its canonical form. The catalog service applies this to every query it
 * receives, so equal queries share one cache entry however the caller built them.
 */
export function normalizeProductListQuery(query: ProductListQuery): NormalizedProductListQuery {
  const q = normalizeText(query.q, SEARCH_QUERY_MAX_LENGTH);
  const category = normalizeText(query.category, MAX_SLUG_LENGTH);
  const collection = normalizeText(query.collection, MAX_SLUG_LENGTH);
  const brands = normalizeKeys(query.brands);
  const colors = normalizeKeys(query.colors);
  const sizes = normalizeSizes(query.sizes);
  const minRating = normalizeRating(query.minRating);

  // Optional keys are added only when set and always in this order: the object is a cache key.
  return {
    ...(q !== undefined && { q }),
    ...(category !== undefined && { category }),
    ...(collection !== undefined && { collection }),
    ...(brands !== undefined && { brands }),
    ...(colors !== undefined && { colors }),
    ...(sizes !== undefined && { sizes }),
    ...normalizePriceRange(query.minPrice, query.maxPrice),
    ...(minRating !== undefined && { minRating }),
    ...(query.inStock === true && { inStock: true }),
    ...(query.onSale === true && { onSale: true }),
    sort: parseSort(query.sort) ?? DEFAULT_SORT,
    page: normalizeCount(query.page, 1, MAX_PAGE),
    pageSize: normalizeCount(query.pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
  };
}

/**
 * Parse the search params of /shop, /shop/[category], /collections/[slug] and /search.
 *
 * @param raw the awaited `searchParams` of the page
 * @param fixed values the route supplies itself; they win over the query string
 */
export function parseListingSearchParams(
  raw: ListingSearchParams,
  fixed: FixedListingScope = {},
): NormalizedProductListQuery {
  return normalizeProductListQuery({
    q: fixed.q ?? firstValue(raw.q),
    category: fixed.category,
    collection: fixed.collection,
    brands: parseList(firstValue(raw.brands)),
    colors: parseList(firstValue(raw.colors)),
    sizes: parseList(firstValue(raw.sizes)),
    minPrice: parsePrice(firstValue(raw.min)),
    maxPrice: parsePrice(firstValue(raw.max)),
    minRating: parseInteger(firstValue(raw.rating)),
    inStock: firstValue(raw.stock) === FLAG_ON,
    onSale: firstValue(raw.sale) === FLAG_ON,
    sort: parseSort(firstValue(raw.sort)),
    page: parseInteger(firstValue(raw.page)),
  });
}
