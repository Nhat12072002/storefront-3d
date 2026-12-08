import type { Metadata } from "next";
import { Suspense } from "react";

import { PageTransition } from "@/components/motion/page-transition";
import { ListingBody, ListingSkeleton } from "@/components/shop/listing-body";
import { SearchHeader } from "@/components/shop/search-header";
import { SearchStart } from "@/components/shop/search-start";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";

const HEADING_ID = "search-title";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true },
};

type SearchPageProps = PageProps<"/search">;

async function SearchContent({ searchParams }: Pick<SearchPageProps, "searchParams">) {
  const raw = (await searchParams).q;
  const query = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";

  return (
    <>
      <SearchHeader headingId={HEADING_ID} query={query} />
      {query ? (
        <Suspense fallback={<ListingSkeleton />}>
          <ListingBody scope={{ kind: "search" }} searchParams={searchParams} />
        </Suspense>
      ) : (
        <SearchStart />
      )}
    </>
  );
}

/** Search results as a listing (filters and sort included), or a place to start before a search. */
export default function SearchPage({ searchParams }: SearchPageProps) {
  return (
    <PageTransition>
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <Suspense fallback={<SearchHeader headingId={HEADING_ID} query="" />}>
          <SearchContent searchParams={searchParams} />
        </Suspense>
      </main>
    </PageTransition>
  );
}
