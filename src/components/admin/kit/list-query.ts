/**
 * The URL state of an admin list: parse and validate a list page's searchParams (page, page size,
 * sort, direction, search text, filters) and build every link that changes them (sortable headers,
 * pagination, filter chips, reset). Pure, so it runs on the server and in the browser alike.
 *
 *   export const ORDER_LIST = defineAdminList({
 *     path: routes.adminOrders(),
 *     sorts: { placed: "desc", total: "desc", number: "asc" },   // column → first direction
 *     defaultSort: "placed",
 *     filters: { status: z.enum(OrderStatus) },
 *   });
 *   const query = ORDER_LIST.parse(await searchParams);          // never throws
 *   ORDER_LIST.href(query, { filters: { status: undefined } });   // "/admin/orders?sort=total"
 *
 * Unknown, malformed or repeated values fall back to the defaults instead of failing, so a
 * hand-edited URL still renders the list. Links leave out every default value, so one list state
 * has one URL. Changing anything but the page returns to page 1.
 */
import { z } from "zod";

export type SortDirection = "asc" | "desc";

/** A page's `searchParams` once awaited. */
export type RawSearchParams = Record<string, string | string[] | undefined>;

/** One schema per filter parameter. A filter holds one value; a value its schema refuses is ignored. */
export type FilterSchemas = Record<string, z.ZodType>;

export type FilterValues<TFilters extends FilterSchemas> = { [K in keyof TFilters]?: z.output<TFilters[K]> };

/** The parameter names every admin list uses. A filter may not take one of them. */
export const LIST_PARAMS = { page: "page", perPage: "per", sort: "sort", dir: "dir", q: "q" } as const;

/** Search text beyond this is cut; the search box has the same `maxLength`. */
export const LIST_SEARCH_MAX_LENGTH = 100;

/** Rows per page on offer; the first is the default. */
export const DEFAULT_PAGE_SIZES: readonly number[] = [25, 50, 100];

const MAX_PAGE = 10_000;
const WHITESPACE_RUN = /\s+/g;
/** Control characters separate words like spaces. PostgreSQL refuses U+0000 in a text value. */
const CONTROL_CHARACTERS = /\p{Cc}/gu;
const RESERVED_PARAMS: ReadonlySet<string> = new Set(Object.values(LIST_PARAMS));

export interface AdminListOptions<TSort extends string, TFilters extends FilterSchemas> {
  /** The list page, built with routes.* ("/admin/orders"). */
  path: string;
  /** Sortable columns, each with the direction it takes when first chosen. */
  sorts: Readonly<Record<TSort, SortDirection>>;
  defaultSort: NoInfer<TSort>;
  filters?: TFilters;
  /** Rows per page on offer, the default first. DEFAULT_PAGE_SIZES when omitted. */
  pageSizes?: readonly number[];
}

/** A list's state after parsing: every field present and valid. */
export interface AdminListQuery<TSort extends string = string, TFilters extends FilterSchemas = FilterSchemas> {
  /** From 1. Services clamp it to the last page (pageWindow). */
  page: number;
  perPage: number;
  sort: TSort;
  dir: SortDirection;
  /** Search text, trimmed with inner whitespace collapsed; "" when there is none. */
  q: string;
  filters: FilterValues<TFilters>;
}

/** A change to a list's state. `q: ""` clears the search; a filter set to undefined is removed. */
export interface AdminListPatch<TSort extends string, TFilters extends FilterSchemas> {
  page?: number;
  perPage?: number;
  sort?: TSort;
  dir?: SortDirection;
  q?: string;
  filters?: Partial<FilterValues<TFilters>>;
}

/** The current sort and the link of each sort choice: DataTable's `sort` prop. */
export interface ListSortState {
  key: string;
  dir: SortDirection;
  /** The link that sorts by `key`: the other direction when it is the current key. */
  hrefFor: (key: string) => string;
}

export interface AdminList<TSort extends string, TFilters extends FilterSchemas> {
  readonly path: string;
  readonly pageSizes: readonly number[];
  readonly filterNames: ReadonlyArray<keyof TFilters & string>;
  parse(raw: RawSearchParams): AdminListQuery<TSort, TFilters>;
  href(query: AdminListQuery<TSort, TFilters>, patch?: AdminListPatch<TSort, TFilters>): string;
  sortHref(query: AdminListQuery<TSort, TFilters>, sort: TSort): string;
  pageHref(query: AdminListQuery<TSort, TFilters>, page: number): string;
  /** The same list without its search and filters; sort and page size stay. */
  resetHref(query: AdminListQuery<TSort, TFilters>): string;
  /** True when a search or a filter narrows the list. */
  isFiltered(query: AdminListQuery<TSort, TFilters>): boolean;
  tableSort(query: AdminListQuery<TSort, TFilters>): ListSortState;
}

/** A repeated parameter (?sort=a&sort=b) is not something our links produce: the first value wins. */
function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function normalizeSearchText(value: string | undefined): string {
  return (value ?? "").replace(CONTROL_CHARACTERS, " ").replace(WHITESPACE_RUN, " ").trim().slice(0, LIST_SEARCH_MAX_LENGTH).trim();
}

const pageSchema = z.coerce.number().int().min(1).max(MAX_PAGE).catch(1);
const directionSchema = z.enum(["asc", "desc"]).optional().catch(undefined);

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

/** Rows to skip and take for a page, with the page clamped to the last one (an empty list has one page). */
export interface ListPageWindow {
  page: number;
  pageCount: number;
  skip: number;
  take: number;
}

export function pageWindow(total: number, page: number, perPage: number): ListPageWindow {
  const pageCount = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, page), pageCount);
  return { page: current, pageCount, skip: (current - 1) * perPage, take: perPage };
}

/** What an admin list service returns for one page. */
export interface AdminListResult<TItem> {
  items: TItem[];
  total: number;
  /** The page served, after clamping. */
  page: number;
  pageCount: number;
  perPage: number;
}

export function defineAdminList<const TSort extends string, TFilters extends FilterSchemas = Record<never, never>>(
  options: AdminListOptions<TSort, TFilters>,
): AdminList<TSort, TFilters> {
  const { path, sorts, defaultSort } = options;
  const filters = options.filters ?? ({} as TFilters);
  const pageSizes = options.pageSizes ?? DEFAULT_PAGE_SIZES;
  const filterNames = Object.keys(filters) as Array<keyof TFilters & string>;
  const clash = filterNames.find((name) => RESERVED_PARAMS.has(name));
  if (clash) throw new Error(`Admin list ${path}: the filter "${clash}" uses a reserved parameter name`);

  const sortKeys = Object.keys(sorts) as TSort[];
  const isSortKey = (value: unknown): value is TSort => typeof value === "string" && sortKeys.includes(value as TSort);
  const perPageSchema = z.coerce
    .number()
    .int()
    .refine((value) => pageSizes.includes(value))
    .catch(pageSizes[0]);

  type Query = AdminListQuery<TSort, TFilters>;
  type Patch = AdminListPatch<TSort, TFilters>;

  const parse = (raw: RawSearchParams): Query => {
    const sortValue = firstValue(raw[LIST_PARAMS.sort]);
    const sort = isSortKey(sortValue) ? sortValue : defaultSort;
    const values: FilterValues<TFilters> = {};
    for (const name of filterNames) {
      const value = firstValue(raw[name])?.trim();
      if (!value) continue;
      const result = filters[name].safeParse(value);
      if (result.success) values[name] = result.data as FilterValues<TFilters>[typeof name];
    }
    return {
      page: pageSchema.parse(firstValue(raw[LIST_PARAMS.page])),
      perPage: perPageSchema.parse(firstValue(raw[LIST_PARAMS.perPage])),
      sort,
      dir: directionSchema.parse(firstValue(raw[LIST_PARAMS.dir])) ?? sorts[sort],
      q: normalizeSearchText(firstValue(raw[LIST_PARAMS.q])),
      filters: values,
    };
  };

  const serialize = (query: Query): string => {
    const params = new URLSearchParams();
    if (query.q) params.set(LIST_PARAMS.q, query.q);
    for (const name of filterNames) {
      const value = query.filters[name];
      if (hasValue(value)) params.set(name, String(value));
    }
    if (query.sort !== defaultSort) params.set(LIST_PARAMS.sort, query.sort);
    if (query.dir !== sorts[query.sort]) params.set(LIST_PARAMS.dir, query.dir);
    if (query.perPage !== pageSizes[0]) params.set(LIST_PARAMS.perPage, String(query.perPage));
    if (query.page > 1) params.set(LIST_PARAMS.page, String(query.page));
    const search = params.toString();
    return search ? `${path}?${search}` : path;
  };

  const apply = (query: Query, patch: Patch): Query => {
    const changesMoreThanPage = Object.keys(patch).some((key) => key !== "page");
    const sort = patch.sort ?? query.sort;
    return {
      page: patch.page ?? (changesMoreThanPage ? 1 : query.page),
      perPage: patch.perPage ?? query.perPage,
      sort,
      dir: patch.dir ?? (patch.sort === undefined ? query.dir : sorts[sort]),
      q: patch.q === undefined ? query.q : normalizeSearchText(patch.q),
      filters: patch.filters ? { ...query.filters, ...patch.filters } : query.filters,
    };
  };

  const href = (query: Query, patch: Patch = {}) => serialize(apply(query, patch));

  const sortHref = (query: Query, sort: TSort) => {
    if (sort !== query.sort) return href(query, { sort });
    return href(query, { sort, dir: query.dir === "asc" ? "desc" : "asc" });
  };

  const clearedFilters = () =>
    Object.fromEntries(filterNames.map((name) => [name, undefined])) as Partial<FilterValues<TFilters>>;

  return {
    path,
    pageSizes,
    filterNames,
    parse,
    href,
    sortHref,
    pageHref: (query, page) => href(query, { page }),
    resetHref: (query) => href(query, { q: "", filters: clearedFilters() }),
    isFiltered: (query) => query.q !== "" || filterNames.some((name) => hasValue(query.filters[name])),
    tableSort: (query) => ({
      key: query.sort,
      dir: query.dir,
      hrefFor: (key) => (isSortKey(key) ? sortHref(query, key) : href(query)),
    }),
  };
}
