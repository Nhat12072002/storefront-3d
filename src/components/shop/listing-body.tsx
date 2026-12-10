import { Container } from "@/components/ui/layout";
import { Pagination } from "@/components/ui/pagination";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { padFigure } from "@/lib/utils";
import {
  parseListingSearchParams,
  type FixedListingScope,
  type ListingSearchParams,
} from "@/lib/validation/listing";
import { listProducts } from "@/server/catalog";

import { ActiveFilterChips } from "./active-filter-chips";
import { activeFilterChips, clearFiltersHref } from "./active-filters";
import { FilterBar } from "./filter-bar";
import { FilterSheet } from "./filter-sheet";
import { ListingGrid } from "./listing-grid";
import { ListingLink, ListingNavigation, ListingResults } from "./listing-navigation";
import { listingHref, RESULTS_ANCHOR_ID, type ListingScope } from "./listing-url";

interface ListingBodyProps {
  scope: ListingScope;
  /** The page's searchParams, awaited here, inside the page's Suspense boundary. */
  searchParams: Promise<ListingSearchParams>;
  /** What the route supplies itself: the category or the collection of its path. */
  fixed?: FixedListingScope;
}

interface ListingEmptyProps {
  scope: ListingScope;
  searchText: string | undefined;
  hasFilters: boolean;
  clearHref: string;
}

/** No product to show: say why in one line, and offer the one way back. */
function ListingEmpty({ scope, searchText, hasFilters, clearHref }: ListingEmptyProps) {
  const title = hasFilters
    ? "Nothing matches all of these filters."
    : scope.kind === "search" && searchText
      ? `Nothing matches “${searchText}”.`
      : "Nothing on this shelf yet.";
  const hint = hasFilters
    ? "Take one away, or clear them all to see the whole list again."
    : "Try a broader word, a maker or a material: headphones, walnut, Okuri.";

  return (
    <div className="flex flex-col items-start gap-5 border-t border-line py-16 md:py-24">
      <p className="type-label text-fg-muted">
        <span className="type-figure text-fg">00</span> products
      </p>
      <h2 className="max-w-[22ch] text-title">{title}</h2>
      <p className="max-w-[46ch] text-body text-fg-muted">{hint}</p>
      {hasFilters ? (
        <ListingLink
          href={clearHref}
          className="inline-flex min-h-11 items-center type-label underline decoration-line-strong underline-offset-4 hover:decoration-fg"
        >
          Clear all filters
        </ListingLink>
      ) : (
        <TextLink href={routes.shop()} variant="standalone">
          See the whole range
        </TextLink>
      )}
    </div>
  );
}

/**
 * The working part of a listing page: the filter bar (a bottom sheet on phones), the count, the
 * chips of the filters in force, the results and the pages. The URL is the state, so every control
 * is a navigation that this component answers on the server.
 */
export async function ListingBody({ scope, searchParams, fixed }: ListingBodyProps) {
  const query = parseListingSearchParams(await searchParams, fixed);
  const result = await listProducts(query);
  const chips = activeFilterChips(scope, query, result.facets);
  const clearHref = clearFiltersHref(scope, query);
  const offset = (result.page - 1) * result.pageSize;

  return (
    <ListingNavigation>
      <Container className="pb-section">
        <FilterBar scope={scope} query={query} facets={result.facets} />
        <div className="flex min-h-16 items-center justify-between gap-4 border-b border-line py-3 lg:border-b-0">
          <p className="type-label text-fg-muted" role="status">
            <span className="type-figure text-fg">{padFigure(result.total)}</span>{" "}
            {result.total === 1 ? "product" : "products"}
          </p>
          <FilterSheet scope={scope} query={query} facets={result.facets} total={result.total} />
        </div>
        <ActiveFilterChips chips={chips} clearHref={clearHref} />
        <ListingResults id={RESULTS_ANCHOR_ID} className="mt-8 scroll-mt-32 md:mt-10">
          {result.items.length > 0 ? (
            <ListingGrid products={result.items} offset={offset} />
          ) : (
            <ListingEmpty scope={scope} searchText={query.q} hasFilters={chips.length > 0} clearHref={clearHref} />
          )}
        </ListingResults>
        {result.pageCount > 1 ? (
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            hrefForPage={(page) => `${listingHref(scope, { ...query, page })}#${RESULTS_ANCHOR_ID}`}
            className="mt-16 md:mt-24"
          />
        ) : null}
      </Container>
    </ListingNavigation>
  );
}

/** The listing while its products load: the bar, the count and six empty tiles, in place. */
export function ListingSkeleton() {
  return (
    <div aria-hidden="true">
      <Container className="pb-section">
        <div className="hidden h-12 border-y border-line lg:block" />
        <div className="flex min-h-16 items-center border-b border-line lg:border-b-0">
          <span className="h-3 w-24 bg-surface" />
        </div>
        <ul className="mt-8 grid grid-cols-2 gap-x-gutter gap-y-12 md:mt-10 md:gap-y-16 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index} className="flex flex-col gap-3">
              <span className="aspect-square rounded-xs bg-surface" />
              <span className="h-3 w-1/3 bg-surface" />
              <span className="h-3 w-2/3 bg-surface" />
            </li>
          ))}
        </ul>
      </Container>
    </div>
  );
}
