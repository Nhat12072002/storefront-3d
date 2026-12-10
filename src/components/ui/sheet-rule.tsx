import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { Breadcrumbs, type BreadcrumbItem } from "./breadcrumbs";

export interface SheetRuleProps {
  /** The trail to this page; the last item is the page itself (no href). */
  items: readonly BreadcrumbItem[];
  /** The sheet's name or number on the right ("Sheet — Cart"); hidden on phones. */
  note: ReactNode;
  className?: string;
}

/**
 * The hairline that opens a page, like the title strip of a drawing sheet: the breadcrumb trail on
 * the left, the sheet's name or number on the right.
 */
export function SheetRule({ items, note, className }: SheetRuleProps) {
  return (
    <div className={cn("flex min-h-11 items-center justify-between gap-6 border-b border-line", className)}>
      <Breadcrumbs items={items} />
      <p className="hidden shrink-0 type-label text-fg-muted sm:block">{note}</p>
    </div>
  );
}
