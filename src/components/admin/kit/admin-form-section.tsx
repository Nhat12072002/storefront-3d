import type { ReactNode } from "react";

import { cn, padFigure } from "@/lib/utils";

export interface AdminFormSectionProps {
  /** Position in the form, from 1: printed "01". */
  index: number;
  /** Id of the heading, which names the section. Unique per page instance: "product-pricing". */
  id: string;
  /** One or two words: "Pricing", "Stock". */
  title: string;
  /** A sentence on what the fields decide, beside them. */
  description?: ReactNode;
  className?: string;
  /** The fields. They stack with a 24 px rhythm; use a grid inside for pairs. */
  children: ReactNode;
}

/**
 * A numbered part of a long admin form, laid out like a row of a specification sheet (the account
 * settings page shows the pattern): from xl the number, title and description in the first four
 * columns and the fields in the other eight, under one hairline; stacked below xl.
 */
export function AdminFormSection({ index, id, title, description, className, children }: AdminFormSectionProps) {
  return (
    <section
      aria-labelledby={id}
      className={cn("grid gap-x-gutter gap-y-6 border-t border-line pt-6 xl:grid-cols-12 xl:pt-8", className)}
    >
      <div className="flex flex-col gap-2 xl:col-span-4">
        <h2 id={id} className="flex items-baseline gap-3 text-title-sm">
          <span className="type-label type-figure text-fg-muted">{padFigure(index)}</span>
          <span>{title}</span>
        </h2>
        {description ? <p className="max-w-[40ch] text-small text-fg-muted">{description}</p> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-6 xl:col-span-8">{children}</div>
    </section>
  );
}
