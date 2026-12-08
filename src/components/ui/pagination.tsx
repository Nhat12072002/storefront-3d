import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";

import { ICON_PROPS } from "@/components/ui/icon";
import { paginationRange } from "@/components/ui/pagination-range";
import { cn } from "@/lib/utils";

export interface PaginationProps {
  /** Current page, from 1. */
  page: number;
  pageCount: number;
  /** URL of a page, built with routes.* + listingSearchParams. Called during render on the server. */
  hrefForPage: (page: number) => string;
  className?: string;
}

const CELL = "inline-flex min-h-11 min-w-11 items-center justify-center transition-colors duration-base";

function StepLink({ href, direction }: { href: string | null; direction: "previous" | "next" }) {
  const isPrevious = direction === "previous";
  const label = isPrevious ? "Previous page" : "Next page";
  const Icon = isPrevious ? ArrowLeft : ArrowRight;
  const content = (
    <>
      <Icon {...ICON_PROPS} className="size-4" />
      <span className="sr-only sm:not-sr-only">{isPrevious ? "Previous" : "Next"}</span>
    </>
  );
  const layout = cn(CELL, "gap-2 px-3 text-small", isPrevious ? "flex-row" : "flex-row-reverse");

  if (!href) {
    return (
      <span aria-disabled="true" className={cn(layout, "text-fg-muted opacity-50")}>
        {content}
      </span>
    );
  }
  return (
    <Link href={href} aria-label={label} className={cn(layout, "text-fg hover:bg-fg/8")}>
      {content}
    </Link>
  );
}

/**
 * Numbered pages with previous / next. Real links, so it works without JavaScript and in a Server
 * Component. Below 640 px the numbers give way to "3 / 12" so the row fits a 320 px screen with
 * 44 px targets.
 */
export function Pagination({ page, pageCount, hrefForPage, className }: PaginationProps) {
  if (pageCount <= 1) return null;
  const entries = paginationRange(page, pageCount);

  return (
    <nav aria-label="Pagination" className={cn("flex items-center justify-between gap-4", className)}>
      <StepLink direction="previous" href={page > 1 ? hrefForPage(page - 1) : null} />
      <p className="type-figure text-small text-fg-muted sm:hidden">
        <span aria-hidden="true">
          <span className="text-fg">{page}</span> / {pageCount}
        </span>
        <span className="sr-only">
          Page {page} of {pageCount}
        </span>
      </p>
      <ol className="type-figure hidden items-center text-small sm:flex">
        {entries.map((entry) =>
          entry.kind === "gap" ? (
            <li key={entry.key} aria-hidden="true" className={cn(CELL, "text-fg-muted")}>
              …
            </li>
          ) : (
            <li key={entry.page}>
              <Link
                href={hrefForPage(entry.page)}
                aria-label={`Page ${entry.page}`}
                aria-current={entry.page === page ? "page" : undefined}
                className={cn(
                  CELL,
                  "relative after:absolute after:inset-x-2.5 after:bottom-1.5 after:h-0.5 after:bg-accent-line after:transition-transform after:duration-base",
                  entry.page === page ? "text-fg after:scale-x-100" : "text-fg-muted after:scale-x-0 hover:text-fg",
                )}
              >
                {entry.page}
              </Link>
            </li>
          ),
        )}
      </ol>
      <StepLink direction="next" href={page < pageCount ? hrefForPage(page + 1) : null} />
    </nav>
  );
}
