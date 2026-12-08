"use client";

import Link from "next/link";

import { routes, listingSearchParams } from "@/config/routes";
import { cn } from "@/lib/utils";
import type { ProductFacets, ProductListQuery, ProductSort } from "@/types/catalog";

import { buildFilterGroups } from "./filter-groups";
import { formatCount } from "./filter-options";
import { FilterPopover } from "./filter-popover";
import { useListingNavigation } from "./listing-navigation";
import { listingHref, selectionOf, withSelection, type FilterSelection, type ListingScope } from "./listing-url";
import { SortOptions, sortLabel } from "./sort-options";

export interface FilterBarProps {
  scope: ListingScope;
  /** The normalised query of the page (sort is always set). */
  query: ProductListQuery & { sort: ProductSort };
  facets: ProductFacets;
}

interface ToggleCellProps {
  label: string;
  isPressed: boolean;
  onToggle: () => void;
}

/** A yes/no filter that lives in the bar itself: the dot fills with blueprint when it is on. */
function ToggleCell({ label, isPressed, onToggle }: ToggleCellProps) {
  return (
    <button
      type="button"
      aria-pressed={isPressed}
      onClick={onToggle}
      className={cn(
        "group/toggle type-label flex min-h-13 items-center gap-2.5 px-5 whitespace-nowrap transition-colors duration-base ease-standard hover:bg-fg/5 focus-visible:outline-offset-[-2px]",
        isPressed ? "text-fg" : "text-fg-muted hover:text-fg",
      )}
    >
      <span
        aria-hidden="true"
        className="relative size-2.5 shrink-0 rounded-full border border-current transition-colors duration-base group-aria-pressed/toggle:border-accent-line"
      >
        <span className="absolute inset-0.5 scale-0 rounded-full bg-accent-line transition-transform duration-base ease-out group-aria-pressed/toggle:scale-100" />
      </span>
      {label}
    </button>
  );
}

/** On a search, the category facet sends the query into a category page, where it stays as a chip. */
function CategoryLinks({ query, facets }: Pick<FilterBarProps, "query" | "facets">) {
  return (
    <ul className="flex flex-col">
      {facets.categories.map((category) => (
        <li key={category.value}>
          <Link
            href={`${routes.category(category.value)}${listingSearchParams({ q: query.q })}`}
            className="flex min-h-11 items-baseline justify-between gap-4 text-body text-fg transition-colors duration-base hover:text-accent"
          >
            <span>{category.label}</span>
            <span className="type-figure text-caption text-fg-muted">{formatCount(category.count)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Desktop filters: one hairline strip under the listing header, like the title block of a drawing.
 * Each group opens a panel; every choice navigates at once (the URL holds the state). Sort sits at
 * the far end. Hidden below the lg breakpoint, where FilterSheet takes over.
 */
export function FilterBar({ scope, query, facets }: FilterBarProps) {
  const { navigate } = useListingNavigation();
  const selection = selectionOf(query);
  const apply = (next: FilterSelection) => navigate(listingHref(scope, withSelection(query, next)));
  const groups = buildFilterGroups({ facets, selection, onChange: apply });
  const hasCategories = scope.kind === "search" && facets.categories.length > 1;

  return (
    <div className="hidden items-stretch border-y border-line lg:flex">
      <div className="flex items-stretch divide-x divide-line border-r border-line">
        <p className="type-label flex items-center pr-5 text-fg-muted">Filter</p>
        {hasCategories ? (
          <FilterPopover label="Category" panelClassName="w-72">
            <CategoryLinks query={query} facets={facets} />
          </FilterPopover>
        ) : null}
        {groups.map((group) => (
          <FilterPopover key={group.id} label={group.label} activeCount={group.activeCount} panelClassName={group.panelClassName}>
            {group.content}
          </FilterPopover>
        ))}
        <ToggleCell
          label="In stock"
          isPressed={selection.inStock === true}
          onToggle={() => apply({ ...selection, inStock: selection.inStock ? undefined : true })}
        />
        <ToggleCell
          label="On sale"
          isPressed={selection.onSale === true}
          onToggle={() => apply({ ...selection, onSale: selection.onSale ? undefined : true })}
        />
      </div>
      <div className="ml-auto flex border-l border-line">
        <FilterPopover label="Sort" valueLabel={sortLabel(query.sort, scope)} align="end" panelClassName="w-64">
          <SortOptions
            scope={scope}
            value={query.sort}
            onChange={(sort) => navigate(listingHref(scope, { ...query, sort, page: undefined }))}
          />
        </FilterPopover>
      </div>
    </div>
  );
}
