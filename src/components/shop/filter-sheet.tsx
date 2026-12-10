"use client";

import { SlidersHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { Drawer } from "@/components/ui/drawer";
import type { ProductFacets, ProductListQuery, ProductSort } from "@/types/catalog";

import { buildFilterGroups } from "./filter-groups";
import { formatCount } from "./filter-options";
import { AvailabilityOptions } from "./filter-scalars";
import { useListingNavigation } from "./listing-navigation";
import {
  EMPTY_SELECTION,
  countSelection,
  listingHref,
  selectionOf,
  withSelection,
  type FilterSelection,
  type ListingScope,
} from "./listing-url";
import { SortOptions } from "./sort-options";

export interface FilterSheetProps {
  scope: ListingScope;
  query: ProductListQuery & { sort: ProductSort };
  facets: ProductFacets;
  /** Products in the current result, for the sheet's description. */
  total: number;
}

function SheetSection({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-6 first:border-t-0 first:pt-0">
      <h3 className="type-label mb-4 flex items-center gap-3 text-fg-muted">
        <span className="type-figure text-fg">{formatCount(index)}</span>
        <span aria-hidden="true" className="h-px w-6 bg-current" />
        <span>{title}</span>
      </h3>
      {children}
    </section>
  );
}

/**
 * Filters and sort on phones and tablets: a bottom sheet that edits a draft. Nothing moves behind it
 * while the shopper chooses; "Show results" applies the draft in one navigation, "Clear all" empties it.
 */
export function FilterSheet({ scope, query, facets, total }: FilterSheetProps) {
  const { navigate } = useListingNavigation();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<FilterSelection>(() => selectionOf(query));
  const [draftSort, setDraftSort] = useState<ProductSort>(query.sort);
  const activeCount = countSelection(selectionOf(query));

  const open = () => {
    // Start from what the page shows now, not from an abandoned draft.
    setDraft(selectionOf(query));
    setDraftSort(query.sort);
    setIsOpen(true);
  };
  const apply = () => {
    setIsOpen(false);
    navigate(listingHref(scope, { ...withSelection(query, draft), sort: draftSort }));
  };
  const groups = buildFilterGroups({ facets, selection: draft, onChange: setDraft });
  const draftCount = countSelection(draft);

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={open}
        iconStart={<SlidersHorizontal {...ICON_PROPS} className="size-4" />}
        className="lg:hidden"
      >
        Filter and sort
        {activeCount > 0 ? <span className="type-figure text-accent"> {formatCount(activeCount)}</span> : null}
      </Button>
      <Drawer
        open={isOpen}
        onOpenChange={setIsOpen}
        side="bottom"
        title="Filter and sort"
        description={`${total} ${total === 1 ? "product" : "products"} now`}
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setDraft(EMPTY_SELECTION)} disabled={draftCount === 0}>
              Clear all
            </Button>
            <Button onClick={apply} className="flex-1" isMagnetic={false}>
              Show results
            </Button>
          </div>
        }
      >
        <SheetSection index={1} title="Sort by">
          <SortOptions scope={scope} value={draftSort} onChange={setDraftSort} />
        </SheetSection>
        {groups.map((group, index) => (
          <SheetSection key={group.id} index={index + 2} title={group.label}>
            {group.content}
          </SheetSection>
        ))}
        <SheetSection index={groups.length + 2} title="Availability">
          <AvailabilityOptions selection={draft} onChange={setDraft} />
        </SheetSection>
      </Drawer>
    </>
  );
}
