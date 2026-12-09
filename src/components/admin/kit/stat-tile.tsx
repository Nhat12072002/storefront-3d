import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type StatDeltaDirection = "up" | "down" | "flat";
export type StatDeltaTone = "positive" | "negative" | "neutral";

export interface StatDelta {
  /** The change as printed: "+12%", "−3". */
  value: string;
  direction: StatDeltaDirection;
  /** Whether the change is good news. Up is not always good (refunds), so it is set apart. */
  tone?: StatDeltaTone;
  /** What it is measured against: "vs previous 30 days". */
  label?: string;
}

const DELTA_ICONS = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus } as const;
const DELTA_WORDS: Record<StatDeltaDirection, string> = { up: "Up", down: "Down", flat: "No change" };
const DELTA_TONES: Record<StatDeltaTone, string> = {
  positive: "text-success",
  negative: "text-error",
  neutral: "text-fg-muted",
};

export interface StatTileProps {
  /** What is counted, a few words: "Orders to fulfil". */
  label: string;
  /** The figure, formatted by the caller: formatCount(12), formatMoney(1_248_000). */
  value: ReactNode;
  delta?: StatDelta;
  /** One quiet line under the figure: "Paid, not yet shipped". */
  note?: ReactNode;
  /** The list behind the figure: the whole tile becomes the link. */
  href?: string;
  className?: string;
}

/**
 * Tiles sit in cells of the grid like the title block of a drawing: phones stack them under
 * hairlines; from sm they pair up, from xl they run four across, the cells split by hairlines.
 */
const TILE_CELL_CLASSES =
  "relative flex min-w-0 flex-col gap-3 border-b border-line py-5 sm:odd:pr-5 sm:even:border-l sm:even:pl-5 xl:border-b-0 xl:border-l xl:px-5 xl:first:border-l-0 xl:first:pl-0";

/** One figure of the overview. Render tiles inside StatGrid (a <dl>): the label is the term. */
export function StatTile({ label, value, delta, note, href, className }: StatTileProps) {
  const DeltaIcon = delta ? DELTA_ICONS[delta.direction] : null;
  return (
    <div className={cn(TILE_CELL_CLASSES, href && "group/tile transition-colors duration-base hover:bg-fg/4", className)}>
      <dt className="type-label text-fg-muted">
        {href ? (
          <Link
            href={href}
            className="transition-colors duration-base group-hover/tile:text-fg after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
          >
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="type-figure text-title font-light text-fg">{value}</dd>
      {delta && DeltaIcon ? (
        <dd className={cn("flex items-center gap-1.5 text-caption", DELTA_TONES[delta.tone ?? "neutral"])}>
          <DeltaIcon {...ICON_PROPS} className="size-3.5 shrink-0" />
          <span className="sr-only">{DELTA_WORDS[delta.direction]} </span>
          <span className="type-figure">{delta.value}</span>
          {delta.label ? <span className="text-fg-muted">{delta.label}</span> : null}
        </dd>
      ) : null}
      {note ? <dd className="text-caption text-fg-muted">{note}</dd> : null}
    </div>
  );
}

/** Tiles per row from xl; below xl they pair up. */
export type StatGridColumns = 2 | 3 | 4;

const GRID_COLUMNS: Record<StatGridColumns, string> = {
  2: "xl:grid-cols-2",
  3: "xl:grid-cols-3",
  4: "xl:grid-cols-4",
};

const GRID_CLASSES = "grid border-t border-line sm:grid-cols-2 xl:border-b";

export interface StatGridProps {
  /** Names the group for screen readers: "Today's figures". */
  label: string;
  /** Tiles per row from xl: match the number of tiles so the row closes. 4 by default. */
  columns?: StatGridColumns;
  className?: string;
  children: ReactNode;
}

/** The <dl> that holds StatTiles: one column on phones, two from sm, `columns` from xl. */
export function StatGrid({ label, columns = 4, className, children }: StatGridProps) {
  return (
    <dl aria-label={label} className={cn(GRID_CLASSES, GRID_COLUMNS[columns], className)}>
      {children}
    </dl>
  );
}

export interface StatGridSkeletonProps {
  tiles?: number;
  columns?: StatGridColumns;
  className?: string;
}

/** Tiles in the shape of the figures while they stream in. */
export function StatGridSkeleton({ tiles = 4, columns = 4, className }: StatGridSkeletonProps) {
  return (
    <div aria-hidden="true" className={cn(GRID_CLASSES, GRID_COLUMNS[columns], className)}>
      {Array.from({ length: tiles }, (_, index) => (
        <div key={index} className={TILE_CELL_CLASSES}>
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-3.5 w-36" />
        </div>
      ))}
    </div>
  );
}
