import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface SpecItem {
  term: ReactNode;
  value: ReactNode;
}

export interface SpecListProps {
  items: readonly SpecItem[];
  /** Two columns from the md breakpoint, for long sheets. */
  columns?: 1 | 2;
  className?: string;
}

/**
 * Spec sheet: term in sans, value in mono figures, a hairline above every row, like the table on
 * a technical drawing. Semantics: one <dl>.
 */
export function SpecList({ items, columns = 1, className }: SpecListProps) {
  return (
    <dl className={cn("grid gap-x-gutter", columns === 2 && "md:grid-cols-2", className)}>
      {items.map((item, index) => (
        <div
          key={index}
          className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-t border-line py-3.5 text-small"
        >
          <dt className="text-fg-muted">{item.term}</dt>
          <dd className="type-figure text-fg">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
