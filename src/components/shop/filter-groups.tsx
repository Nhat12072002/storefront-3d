"use client";

import type { ReactNode } from "react";

import type { ProductFacets } from "@/types/catalog";

import { ColourSwatchList, FacetCheckboxList, SizeChipList } from "./filter-options";
import { RatingOptions } from "./filter-scalars";
import type { FilterSelection } from "./listing-url";
import { PriceRange, hasPriceSpread } from "./price-range";

export type FilterGroupId = "brand" | "colour" | "size" | "price" | "rating";

export interface FilterGroup {
  id: FilterGroupId;
  label: string;
  /** Values in force in this group. */
  activeCount: number;
  /** Width of the desktop panel. */
  panelClassName: string;
  content: ReactNode;
}

export interface FilterGroupsInput {
  facets: ProductFacets;
  selection: FilterSelection;
  onChange: (next: FilterSelection) => void;
}

/** A list facet is worth showing when it offers a real choice, or when one of its values is set. */
function offersChoice(optionCount: number, selected: readonly string[] | undefined): boolean {
  return optionCount > 1 || (selected?.length ?? 0) > 0;
}

function listGroups({ facets, selection, onChange }: FilterGroupsInput): FilterGroup[] {
  const groups: FilterGroup[] = [];
  if (offersChoice(facets.brands.length, selection.brands)) {
    groups.push({
      id: "brand",
      label: "Brand",
      activeCount: selection.brands?.length ?? 0,
      panelClassName: "w-72",
      content: (
        <FacetCheckboxList
          legend="Brand"
          options={facets.brands}
          selected={selection.brands}
          onChange={(brands) => onChange({ ...selection, brands })}
        />
      ),
    });
  }
  if (offersChoice(facets.colors.length, selection.colors)) {
    groups.push({
      id: "colour",
      label: "Colour",
      activeCount: selection.colors?.length ?? 0,
      panelClassName: "w-[26rem]",
      content: (
        <ColourSwatchList
          legend="Colour"
          options={facets.colors}
          selected={selection.colors}
          onChange={(colors) => onChange({ ...selection, colors })}
        />
      ),
    });
  }
  if (offersChoice(facets.sizes.length, selection.sizes)) {
    groups.push({
      id: "size",
      label: "Size",
      activeCount: selection.sizes?.length ?? 0,
      panelClassName: "w-[24rem]",
      content: (
        <SizeChipList
          legend="Size"
          options={facets.sizes}
          selected={selection.sizes}
          onChange={(sizes) => onChange({ ...selection, sizes })}
        />
      ),
    });
  }
  return groups;
}

function rangeGroups({ facets, selection, onChange }: FilterGroupsInput): FilterGroup[] {
  const hasPrice = selection.minPrice !== undefined || selection.maxPrice !== undefined;
  const groups: FilterGroup[] = [];
  if (hasPriceSpread(facets.priceRange) || hasPrice) {
    groups.push({
      id: "price",
      label: "Price",
      activeCount: Number(hasPrice),
      panelClassName: "w-[22rem]",
      content: (
        <PriceRange
          // A new range from the URL (a chip removed, "Clear all") starts the slider again from it.
          key={`${selection.minPrice ?? "min"}-${selection.maxPrice ?? "max"}`}
          bounds={facets.priceRange}
          minPrice={selection.minPrice}
          maxPrice={selection.maxPrice}
          onCommit={(range) => onChange({ ...selection, ...range })}
        />
      ),
    });
  }
  groups.push({
    id: "rating",
    label: "Rating",
    activeCount: Number(selection.minRating !== undefined),
    panelClassName: "w-72",
    content: (
      <RatingOptions value={selection.minRating} onChange={(minRating) => onChange({ ...selection, minRating })} />
    ),
  });
  return groups;
}

/**
 * The filter groups a listing offers, in reading order. The desktop bar puts each in a panel, the
 * phone sheet stacks them; both pass the same selection in and get the next one back.
 */
export function buildFilterGroups(input: FilterGroupsInput): FilterGroup[] {
  return [...listGroups(input), ...rangeGroups(input)];
}
