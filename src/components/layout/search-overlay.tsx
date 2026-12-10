"use client";

import { ArrowRight, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import { routes } from "@/config/routes";
import { useUiStore } from "@/stores/ui-store";

import type { NavProduct } from "./navigation-types";
import { SearchResults } from "./search-results";
import { useSearchSuggestions } from "./use-search-suggestions";

interface SearchOverlayProps {
  popularProducts: NavProduct[];
}

/**
 * Full-screen search on stone: one large input, live suggestions as the shopper types (terms,
 * categories, makers, products with their cut-outs), popular searches before anything is typed.
 * Enter opens the results page for the query.
 */
export function SearchOverlay({ popularProducts }: SearchOverlayProps) {
  const isOpen = useUiStore((state) => state.isSearchOpen);
  const closeSearch = useUiStore((state) => state.closeSearch);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [text, setText] = useState("");
  const { query, status, suggestions } = useSearchSuggestions(text);

  const goTo = (href: string) => {
    closeSearch();
    router.push(href);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (query) goTo(routes.search(query));
  };

  return (
    <Modal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) closeSearch();
      }}
      labelledBy={titleId}
      initialFocusRef={inputRef}
      className="inset-0 h-dvh w-full opacity-0 transition-[opacity,overlay,display] transition-discrete duration-slow ease-out open:opacity-100 starting:open:opacity-0"
    >
      <div className="ground-stone h-full overflow-y-auto overscroll-contain" data-lenis-prevent="">
        <div className="mx-auto flex w-full max-w-page flex-col gap-10 px-margin pt-5 pb-16">
          <div className="flex items-center justify-between gap-6">
            <h2 id={titleId} className="type-label text-fg-muted">
              Search the store
            </h2>
            <button
              type="button"
              onClick={closeSearch}
              className="-mr-2.5 inline-flex min-h-11 items-center gap-2 rounded-xs px-2.5 text-small transition-colors hover:bg-fg/6"
            >
              Close
              <X {...ICON_PROPS} className="size-5" />
            </button>
          </div>

          <form role="search" onSubmit={onSubmit} className="group/search relative flex items-center gap-4 border-b border-line-strong pb-4 focus-within:border-fg">
            <Search {...ICON_PROPS} className="size-6 shrink-0 text-fg-muted md:size-8" />
            <label htmlFor={`${titleId}-input`} className="sr-only">
              Search products, categories and makers
            </label>
            <input
              ref={inputRef}
              id={`${titleId}-input`}
              type="search"
              name="q"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Headphones, walnut, Okuri…"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={80}
              className="min-w-0 flex-1 bg-transparent text-headline font-light outline-none placeholder:text-fg-muted/55 [&::-webkit-search-cancel-button]:hidden"
            />
            {status === "loading" ? <Spinner label="Searching" /> : null}
            <button
              type="submit"
              disabled={!query}
              aria-label="Show all results"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-fill text-on-accent transition-[background-color,opacity] hover:bg-accent-fill-hover disabled:opacity-0"
            >
              <ArrowRight {...ICON_PROPS} className="size-5" />
            </button>
          </form>

          <SearchResults
            query={query}
            status={status}
            suggestions={suggestions}
            popularProducts={popularProducts}
            onClose={closeSearch}
          />
        </div>
      </div>
    </Modal>
  );
}
