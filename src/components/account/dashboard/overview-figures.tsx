import { Skeleton } from "@/components/ui/skeleton";
import { cn, padFigure } from "@/lib/utils";

export interface OverviewFigure {
  term: string;
  value: number;
  /** One line under the figure: "Last placed Dec 7, 2026". */
  note: string;
}

/**
 * Phones: one row per figure, the term and its note on the left and the count on the right, under
 * hairlines. From md: three columns read like the title block of a drawing, each count large at the
 * foot of its column and the columns split by hairlines.
 */
const FIGURE_CLASSES =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b border-line py-5 md:grid-cols-1 md:grid-rows-[auto_1fr_auto] md:items-stretch md:gap-y-0 md:border-b-0 md:border-l md:py-6 md:pl-6 md:first:border-l-0 md:first:pl-0";

/** The counts of the account in mono figures: orders, saved addresses, saved pieces. */
export function OverviewFigures({ figures, className }: { figures: readonly OverviewFigure[]; className?: string }) {
  return (
    <dl className={cn("grid border-t border-line md:grid-cols-3 md:border-b", className)}>
      {figures.map((figure) => (
        <div key={figure.term} className={FIGURE_CLASSES}>
          <dt className="col-start-1 row-start-1 type-label text-fg-muted">{figure.term}</dt>
          <dd className="col-start-2 row-span-2 row-start-1 type-figure text-title font-light text-fg md:col-start-1 md:row-span-1 md:row-start-2 md:mt-10 md:text-headline">
            {padFigure(figure.value)}
          </dd>
          <dd className="col-start-1 row-start-2 text-small text-fg-muted md:row-start-3 md:mt-3">{figure.note}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Three columns in the shape of the figures while the overview streams in. */
export function OverviewFiguresSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("grid border-t border-line md:grid-cols-3 md:border-b", className)}>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className={FIGURE_CLASSES}>
          <Skeleton className="col-start-1 row-start-1 h-3 w-20" />
          <Skeleton className="col-start-2 row-span-2 row-start-1 h-9 w-14 md:col-start-1 md:row-span-1 md:row-start-2 md:mt-10 md:h-16 md:w-24" />
          <Skeleton className="col-start-1 row-start-2 h-4 w-32 md:row-start-3 md:mt-3" />
        </div>
      ))}
    </div>
  );
}
