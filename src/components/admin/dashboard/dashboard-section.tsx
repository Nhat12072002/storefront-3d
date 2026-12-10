import type { ReactNode } from "react";

import { cn, padFigure } from "@/lib/utils";

export interface DashboardSectionProps {
  /** Id of the heading, which names the section. Prefixed with the page: "overview-sales". */
  id: string;
  /** Position among the dashboard's numbered parts, printed "01" like a Panel's. */
  index: number;
  title: string;
  className?: string;
  children: ReactNode;
}

/**
 * An unframed part of the dashboard: the numbered mono heading of a Panel without the frame, for
 * content that brings its own rules (a StatGrid).
 */
export function DashboardSection({ id, index, title, className, children }: DashboardSectionProps) {
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex min-h-11 items-center">
        <h2 id={id} className="type-label text-fg-muted">
          <span className="type-figure text-fg">{padFigure(index)}</span>
          <span aria-hidden="true"> — </span>
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}
