"use client";

import { useId } from "react";

import { Radio } from "@/components/ui/radio";
import { PRODUCT_SORTS, PRODUCT_SORT_LABELS, type ProductSort } from "@/types/catalog";

import type { ListingScope } from "./listing-url";

/**
 * Label of a sort on a given listing. The default order is not the same everywhere: a search is
 * ordered by relevance and a collection by its curated order, so "Featured" would say the wrong thing.
 */
export function sortLabel(sort: ProductSort, scope: ListingScope): string {
  if (sort !== "featured") return PRODUCT_SORT_LABELS[sort];
  if (scope.kind === "search") return "Relevance";
  if (scope.kind === "collection") return "Curated order";
  return PRODUCT_SORT_LABELS.featured;
}

export interface SortOptionsProps {
  scope: ListingScope;
  value: ProductSort;
  onChange: (next: ProductSort) => void;
}

/** The sort orders as radios: one list for the desktop panel and the phone sheet alike. */
export function SortOptions({ scope, value, onChange }: SortOptionsProps) {
  const name = useId();
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className="sr-only">Sort by</legend>
      {PRODUCT_SORTS.map((sort) => (
        <Radio
          key={sort}
          name={name}
          value={sort}
          checked={value === sort}
          onChange={() => onChange(sort)}
          label={sortLabel(sort, scope)}
        />
      ))}
    </fieldset>
  );
}
