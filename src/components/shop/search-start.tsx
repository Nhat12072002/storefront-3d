import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { ICON_PROPS } from "@/components/ui/icon";
import { Container, Grid } from "@/components/ui/layout";
import { routes } from "@/config/routes";
import { padFigure } from "@/lib/utils";
import { getCategories, POPULAR_SEARCHES } from "@/server/catalog";

/** Before the first search: what others look for, and the categories to browse instead. */
export async function SearchStart() {
  const categories = await getCategories();
  const topLevel = categories.filter((category) => category.parentSlug === null && category.productCount > 0);

  return (
    <Container className="pb-section">
      <Grid className="gap-y-14 border-t border-line pt-10 md:pt-14">
        <section aria-labelledby="search-popular" className="col-span-4 md:col-span-8 lg:col-span-5">
          <h2 id="search-popular" className="type-label text-fg-muted">
            Popular searches
          </h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {POPULAR_SEARCHES.map((term) => (
              <li key={term}>
                <Link
                  href={routes.search(term)}
                  className="inline-flex min-h-11 items-center border border-line-strong px-4 text-small transition-colors duration-fast hover:border-fg hover:bg-fg/5"
                >
                  {term}
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="search-browse" className="col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-7">
          <h2 id="search-browse" className="type-label text-fg-muted">
            Or browse a category
          </h2>
          <ul className="mt-5 border-t border-line">
            {topLevel.map((category, index) => (
              <li key={category.slug} className="border-b border-line">
                <Link
                  href={routes.category(category.slug)}
                  className="group/row flex min-h-16 items-center gap-5 text-title-sm transition-colors duration-fast hover:text-accent"
                >
                  <span className="type-figure text-label text-fg-muted">{padFigure(index + 1)}</span>
                  <span className="flex-1">{category.name}</span>
                  <span className="type-figure text-label text-fg-muted">{padFigure(category.productCount)}</span>
                  <ArrowRight
                    {...ICON_PROPS}
                    className="size-4 transition-transform duration-fast group-hover/row:translate-x-1"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </Grid>
    </Container>
  );
}
