import Link from "next/link";

import { Pagination } from "@/components/ui/pagination";
import { cn } from "@/lib/utils";

import { formatCount, type CountNoun } from "./format";
import type { AdminList, AdminListQuery, AdminListResult, FilterSchemas } from "./list-query";

export interface ListFooterProps<TSort extends string, TFilters extends FilterSchemas> {
  list: AdminList<TSort, TFilters>;
  query: AdminListQuery<TSort, TFilters>;
  /** The page the service served (its page is clamped to the last one). */
  result: Pick<AdminListResult<unknown>, "total" | "page" | "pageCount" | "perPage">;
  /** What the rows are: { one: "order", other: "orders" }. */
  noun: CountNoun;
  className?: string;
}

/**
 * Under an admin list: which rows are on screen ("26–50 of 128 orders"), the page sizes on offer,
 * and the pages. All real links, so it works without JavaScript. Renders nothing for an empty list.
 */
export function ListFooter<TSort extends string, TFilters extends FilterSchemas>({
  list,
  query,
  result,
  noun,
  className,
}: ListFooterProps<TSort, TFilters>) {
  if (result.total === 0) return null;
  const first = (result.page - 1) * result.perPage + 1;
  const last = Math.min(result.total, result.page * result.perPage);
  const isSizeChoiceUseful = result.total > Math.min(...list.pageSizes);

  return (
    <div
      className={cn(
        "mt-4 flex flex-col gap-x-8 gap-y-2 border-t border-line pt-2 md:flex-row md:items-center md:justify-between",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <p className="type-label text-fg-muted">
          <span className="type-figure text-fg">
            {first}–{last}
          </span>{" "}
          of <span className="type-figure text-fg">{formatCount(result.total)}</span>{" "}
          {result.total === 1 ? noun.one : noun.other}
        </p>
        {isSizeChoiceUseful ? (
          <div role="group" aria-label="Rows per page" className="flex items-center gap-1">
            <span aria-hidden="true" className="mr-1 type-label text-fg-muted">
              Rows
            </span>
            {list.pageSizes.map((size) => {
              const isCurrent = size === query.perPage;
              return (
                <Link
                  key={size}
                  href={list.href(query, { perPage: size })}
                  aria-label={`${size} rows per page`}
                  aria-current={isCurrent ? "true" : undefined}
                  className={cn(
                    "relative inline-flex min-h-11 min-w-11 items-center justify-center type-figure text-small transition-colors duration-base",
                    "after:absolute after:inset-x-2.5 after:bottom-1.5 after:h-0.5 after:bg-accent-line after:transition-transform after:duration-base",
                    isCurrent ? "text-fg after:scale-x-100" : "text-fg-muted after:scale-x-0 hover:text-fg",
                  )}
                >
                  {size}
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
      <Pagination
        page={result.page}
        pageCount={result.pageCount}
        hrefForPage={(page) => list.pageHref(query, page)}
      />
    </div>
  );
}
