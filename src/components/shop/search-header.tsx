import { Search } from "lucide-react";
import Form from "next/form";

import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ICON_PROPS } from "@/components/ui/icon";
import { Container, Section } from "@/components/ui/layout";
import { routes } from "@/config/routes";

/** Longest search text echoed in the heading; the field keeps all of it. */
const MAX_ECHO_LENGTH = 60;

interface SearchHeaderProps {
  headingId: string;
  /** The search text, trimmed; empty before the first search. */
  query: string;
}

function echo(query: string): string {
  return query.length > MAX_ECHO_LENGTH ? `${query.slice(0, MAX_ECHO_LENGTH)}…` : query;
}

/**
 * The opening of the search page: the sheet rule, the question as the title, and the field itself,
 * large and underlined like the search overlay. A plain GET form, so it works before hydration.
 */
export function SearchHeader({ headingId, query }: SearchHeaderProps) {
  return (
    <Section spacing="none" aria-labelledby={headingId} className="pt-4 pb-6 md:pt-6 md:pb-10">
      <Container>
        <div className="flex min-h-11 items-center justify-between gap-6 border-b border-line">
          <Breadcrumbs items={[{ label: "Home", href: routes.home() }, { label: "Search" }]} />
          <p className="hidden shrink-0 type-label text-fg-muted sm:block">Sheet — Search</p>
        </div>
        <h1 id={headingId} className="mt-10 max-w-[18ch] text-display break-words md:mt-14">
          {query ? (
            <>
              Results for <span className="text-fg-muted">“{echo(query)}”</span>
            </>
          ) : (
            "Search the range."
          )}
        </h1>
        <Form
          action={routes.search()}
          role="search"
          className="mt-8 flex max-w-3xl items-center gap-4 border-b border-line-strong transition-colors duration-fast focus-within:border-accent-line md:mt-12"
        >
          <label htmlFor="search-page-query" className="sr-only">
            Search products
          </label>
          <input
            key={query}
            id="search-page-query"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Headphones, walnut, Okuri"
            autoComplete="off"
            enterKeyHint="search"
            className="min-h-16 min-w-0 flex-1 bg-transparent text-title outline-none placeholder:text-fg-muted/60"
          />
          <button
            type="submit"
            aria-label="Search"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors duration-fast hover:bg-fg/8"
          >
            <Search {...ICON_PROPS} className="size-5" />
          </button>
        </Form>
      </Container>
    </Section>
  );
}
