import { Skeleton } from "@/components/ui/skeleton";

import { DataTableSkeleton, type DataTableColumnShape } from "./data-table";

export interface AdminListSkeletonProps {
  /** The table's own columns: the heads print while the rows load. */
  columns: readonly DataTableColumnShape[];
  /** What screen readers hear while it shows: "Loading customers". */
  label: string;
  /** Selects in the filter bar beside the search box. */
  selects: number;
  /** The bar has a search box (most lists do). */
  hasSearch?: boolean;
  className?: string;
}

/**
 * A list page while its rows load, for the <Suspense> around the component that renders FilterBar,
 * DataTable and ListFooter: the bar's search, selects and Apply button in outline, the count line,
 * then the table's heads over breathing rows. Same footprint as the list, so nothing jumps.
 */
export function AdminListSkeleton({ columns, label, selects, hasSearch = true, className }: AdminListSkeletonProps) {
  return (
    <div className={className}>
      <div aria-hidden="true" className="mb-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-4">
          {hasSearch ? (
            <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-2">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : null}
          {Array.from({ length: selects }, (_, index) => (
            <div key={index} className="flex min-w-0 flex-[1_1_10rem] flex-col gap-2 sm:flex-[0_1_13rem]">
              <Skeleton className="h-3.5 w-16" />
              <Skeleton className="h-11 w-full" />
            </div>
          ))}
          <Skeleton className="h-11 w-20" />
        </div>
        <Skeleton className="h-3.5 w-24" />
      </div>
      <DataTableSkeleton columns={columns} label={label} />
    </div>
  );
}
