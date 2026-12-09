import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { cn } from "@/lib/utils";

import type { ListSortState, SortDirection } from "./list-query";
import { ScrollFrame } from "./scroll-frame";

export interface DataTableColumn<TRow> {
  /** Unique within the table. */
  key: string;
  /** Short, sentence case: "Placed", "Total". */
  header: string;
  cell: (row: TRow) => ReactNode;
  /** Counts and money: right-aligned mono figures, header included. */
  isNumeric?: boolean;
  /** Sort key of the list (defineAdminList `sorts`): the header becomes a sorting link. */
  sortKey?: string;
  /** The cell that names the row (<th scope="row">) and carries the row link. Default: the first column. */
  isRowHeader?: boolean;
  /** The cell holds its own controls (a button, a form): it is raised above the row link to stay usable. */
  isInteractive?: boolean;
  /** Hidden below this width, to keep phones to the columns that matter. */
  hideBelow?: "md" | "lg";
  /** Extra classes for the column's cells: a width, or `whitespace-normal` to let long text wrap. */
  className?: string;
}

/** The parts of a column the skeleton needs, so the same column list serves both. */
export type DataTableColumnShape = Pick<DataTableColumn<never>, "key" | "header" | "isNumeric" | "hideBelow" | "className">;

const HIDE_BELOW: Record<NonNullable<DataTableColumn<never>["hideBelow"]>, string> = {
  md: "max-md:hidden",
  lg: "max-lg:hidden",
};

const ARIA_SORT: Record<SortDirection, "ascending" | "descending"> = { asc: "ascending", desc: "descending" };

/** Every cell: room on both sides, one line by default (the frame scrolls instead of rows growing). */
const CELL_CLASSES = "px-3 py-3 align-middle whitespace-nowrap";
const HEAD_CELL_CLASSES = "h-11 px-3 text-left align-middle type-label font-normal whitespace-nowrap text-fg-muted";

/**
 * The row link spreads over the whole row through its ::after (rows are positioned), so the row is
 * the target; the focus ring is drawn on that overlay, around the row.
 */
const ROW_LINK_CLASSES =
  "font-medium text-fg underline decoration-transparent underline-offset-[0.22em] transition-[text-decoration-color] duration-base group-hover/row:decoration-current after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring";

function columnClasses(column: DataTableColumnShape): string {
  return cn(column.isNumeric && "text-right type-figure", column.hideBelow && HIDE_BELOW[column.hideBelow], column.className);
}

function SortIcon({ dir }: { dir: SortDirection | null }) {
  const Icon = dir === "asc" ? ArrowUp : dir === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <Icon
      {...ICON_PROPS}
      className={cn("size-3.5 shrink-0 transition-opacity duration-base", dir ? "text-accent" : "opacity-45 group-hover/sort:opacity-100")}
    />
  );
}

function HeaderCell<TRow>({ column, sort }: { column: DataTableColumn<TRow>; sort?: ListSortState }) {
  const classes = cn(HEAD_CELL_CLASSES, column.isNumeric && "text-right", column.hideBelow && HIDE_BELOW[column.hideBelow]);
  if (!column.sortKey || !sort) {
    return (
      <th scope="col" className={classes}>
        {column.header}
      </th>
    );
  }
  const activeDir = sort.key === column.sortKey ? sort.dir : null;
  return (
    <th scope="col" aria-sort={activeDir ? ARIA_SORT[activeDir] : undefined} className={classes}>
      <Link
        href={sort.hrefFor(column.sortKey)}
        className={cn(
          "group/sort inline-flex min-h-11 items-center gap-1.5 transition-colors duration-base hover:text-fg",
          activeDir && "text-fg",
          column.isNumeric && "flex-row-reverse",
        )}
      >
        <span>
          <VisuallyHidden>Sort by </VisuallyHidden>
          {column.header}
        </span>
        <SortIcon dir={activeDir} />
      </Link>
    </th>
  );
}

export interface DataTableProps<TRow> {
  /** Names the table; screen readers announce it. Visible only with isCaptionShown. */
  caption: string;
  isCaptionShown?: boolean;
  columns: readonly DataTableColumn<TRow>[];
  rows: readonly TRow[];
  /** Stable key of a row (its id). */
  rowKey: (row: TRow) => string;
  /** The row's own page. Its row-header cell becomes a real link spread over the row. */
  rowHref?: (row: TRow) => string;
  /** Current sort and the sorting links: `LIST.tableSort(query)`. */
  sort?: ListSortState;
  /** Shown instead of the table when there are no rows: an EmptyState. */
  empty: ReactNode;
  className?: string;
}

/**
 * The admin's table: a real <table> with a caption, mono column heads, right-aligned figures,
 * optional sorting links in the heads (aria-sort on the sorted one), and rows that open their record
 * through a real link. Phones scroll it sideways inside its own frame. A Server Component; also
 * usable from Client Components.
 */
export function DataTable<TRow>({
  caption,
  isCaptionShown = false,
  columns,
  rows,
  rowKey,
  rowHref,
  sort,
  empty,
  className,
}: DataTableProps<TRow>) {
  if (rows.length === 0) return <div className={className}>{empty}</div>;
  const headerIndex = Math.max(
    0,
    columns.findIndex((column) => column.isRowHeader),
  );

  return (
    <ScrollFrame label={caption} className={cn("-mx-3", className)}>
      <table className="w-full border-collapse text-small">
        <caption className={isCaptionShown ? "px-3 pb-3 text-left type-label text-fg-muted" : "sr-only"}>
          {caption}
        </caption>
        <thead>
          <tr className="border-b border-line-strong">
            {columns.map((column) => (
              <HeaderCell key={column.key} column={column} sort={sort} />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const href = rowHref?.(row);
            return (
              <tr
                key={rowKey(row)}
                className="group/row relative border-b border-line transition-colors duration-base hover:bg-fg/4"
              >
                {columns.map((column, index) => {
                  const content = column.cell(row);
                  const classes = cn(CELL_CLASSES, columnClasses(column), column.isInteractive && "relative z-raised");
                  if (index !== headerIndex) {
                    return (
                      <td key={column.key} className={classes}>
                        {content}
                      </td>
                    );
                  }
                  return (
                    <th key={column.key} scope="row" className={cn(classes, "text-left font-normal")}>
                      {href ? (
                        <Link href={href} className={ROW_LINK_CLASSES}>
                          {content}
                        </Link>
                      ) : (
                        content
                      )}
                    </th>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </ScrollFrame>
  );
}

/** Skeleton bar widths, cycled across cells so the placeholder rows do not look stamped. */
const SKELETON_WIDTHS = ["w-28", "w-20", "w-36", "w-16", "w-24"];
const DEFAULT_SKELETON_ROWS = 8;

export interface DataTableSkeletonProps {
  /** The table's own columns: the heads print, the cells breathe. */
  columns: readonly DataTableColumnShape[];
  /** What screen readers hear while it shows: "Loading orders". */
  label: string;
  rows?: number;
  className?: string;
}

/** The table's frame and heads with placeholder rows, for the <Suspense> fallback of a list page. */
export function DataTableSkeleton({ columns, label, rows = DEFAULT_SKELETON_ROWS, className }: DataTableSkeletonProps) {
  return (
    <div role="status" className={cn("-mx-3 overflow-hidden", className)}>
      <VisuallyHidden>{label}</VisuallyHidden>
      <table aria-hidden="true" className="w-full border-collapse text-small">
        <thead>
          <tr className="border-b border-line-strong">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(HEAD_CELL_CLASSES, column.isNumeric && "text-right", column.hideBelow && HIDE_BELOW[column.hideBelow])}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, rowIndex) => (
            <tr key={rowIndex} className="border-b border-line">
              {columns.map((column, columnIndex) => (
                <td key={column.key} className={cn(CELL_CLASSES, columnClasses(column))}>
                  <Skeleton
                    className={cn(
                      "h-3.5",
                      SKELETON_WIDTHS[(rowIndex + columnIndex) % SKELETON_WIDTHS.length],
                      column.isNumeric && "ml-auto w-14",
                    )}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
