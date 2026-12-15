import type { ReactNode } from "react";

import { cn, padFigure } from "@/lib/utils";

export interface DashboardSectionProps {
  /** Id of the heading, which names the section. Prefixed with the page: "overview-sales". */
  id: string;
  /** Position among the dashboard's numbered parts, printed "01" like a Panel's. */
  index: number;
  title: string;
  /** Right of the heading, under it on phones: a control that scopes the section (the period). */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * An unframed part of the dashboard: the numbered mono heading of a Panel without the frame, for
 * content that brings its own rules (a StatGrid).
 */
export function DashboardSection({ id, index, title, actions, className, children }: DashboardSectionProps) {
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex min-h-11 flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-end sm:justify-between">
        <h2 id={id} className="flex min-h-11 items-center type-label text-fg-muted">
          <span>
            <span className="type-figure text-fg">{padFigure(index)}</span>
            <span aria-hidden="true"> — </span>
            {title}
          </span>
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
