import type { ReactNode } from "react";

import { cn, padFigure } from "@/lib/utils";

export interface SheetSectionProps {
  /** Position on the page, from 1: printed "01". */
  index: number;
  /** Id of the heading, for aria-labelledby. */
  id: string;
  title: string;
  /** One or two sentences under the title. */
  description?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * A numbered part of an account page, laid out like a row of a specification sheet: from lg the
 * number, title and a sentence of context in the first three columns, the content in the next six,
 * under one hairline. Stacked on smaller screens.
 */
export function SheetSection({ index, id, title, description, className, children }: SheetSectionProps) {
  return (
    <section
      aria-labelledby={id}
      className={cn("grid gap-x-gutter gap-y-8 border-t border-line pt-6 md:pt-8 lg:grid-cols-9", className)}
    >
      <div className="flex flex-col gap-3 lg:col-span-3">
        <h2 id={id} className="flex items-baseline gap-4 text-title-sm">
          <span className="type-label type-figure text-fg-muted">{padFigure(index)}</span>
          <span>{title}</span>
        </h2>
        {description ? <p className="max-w-[34ch] text-small text-fg-muted">{description}</p> : null}
      </div>
      <div className="min-w-0 lg:col-span-6">{children}</div>
    </section>
  );
}

export interface SheetSectionHeadProps {
  index: number;
  id: string;
  title: string;
  /** A link at the far end of the rule ("All orders"). */
  aside?: ReactNode;
  className?: string;
}

/**
 * The title line of a part of the overview: "02 — Recent orders" on a hairline, a link at its end,
 * both centred on one 44px band like the sheet rule at the top of the page.
 */
export function SheetSectionHead({ index, id, title, aside, className }: SheetSectionHeadProps) {
  return (
    <div className={cn("flex min-h-11 items-center justify-between gap-6 border-b border-line", className)}>
      <h2 id={id} className="type-label text-fg-muted">
        <span className="type-figure text-fg">{padFigure(index)}</span>
        <span aria-hidden="true"> — </span>
        <span>{title}</span>
      </h2>
      {aside}
    </div>
  );
}
