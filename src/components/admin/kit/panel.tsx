import type { ReactNode } from "react";

import { cn, padFigure } from "@/lib/utils";

export interface PanelProps {
  /** A few words: "Customer", "Shipping address", "Timeline". */
  title: string;
  /**
   * Id of the heading, which then names the section. Unique per page instance: prefix it with the
   * page ("order-customer"), since pages left behind stay in the document in a hidden Activity.
   */
  id?: string;
  /** Position among the page's panels, printed "01" before the title, when the page numbers them. */
  index?: number;
  /** Beside the title: a TextLink ("Edit"), a small button. */
  actions?: ReactNode;
  headingLevel?: 2 | 3;
  /** Classes for the body; `p-0` when a table or a list runs to the frame. */
  bodyClassName?: string;
  className?: string;
  children: ReactNode;
}

/**
 * A framed part of a detail page: a mono title strip over a hairline, like a cell of a drawing's
 * title block, then the content.
 */
export function Panel({
  title,
  id,
  index,
  actions,
  headingLevel = 2,
  bodyClassName,
  className,
  children,
}: PanelProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col border border-line", className)}>
      <div className="flex min-h-11 items-center justify-between gap-4 border-b border-line px-4 md:px-5">
        <Heading id={id} className="type-label text-fg-muted">
          {index ? (
            <>
              <span className="type-figure text-fg">{padFigure(index)}</span>
              <span aria-hidden="true"> — </span>
            </>
          ) : null}
          {title}
        </Heading>
        {actions ? <div className="-mr-2 flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      <div className={cn("min-w-0 p-4 md:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export interface DefinitionItem {
  term: ReactNode;
  value: ReactNode;
  /** Figures (amounts, counts, ids, dates): mono, tabular. */
  isFigure?: boolean;
}

export interface DefinitionListProps {
  items: readonly DefinitionItem[];
  /** Two columns of pairs from md, for long records. */
  columns?: 1 | 2;
  className?: string;
}

/**
 * Facts of a record, term beside value under hairlines: a lighter SpecList that keeps words in the
 * sans and sets only figures in mono. Long values (emails, ids) wrap anywhere instead of spilling.
 */
export function DefinitionList({ items, columns = 1, className }: DefinitionListProps) {
  return (
    <dl className={cn("grid gap-x-8", columns === 2 && "md:grid-cols-2", className)}>
      {items.map((item, index) => (
        <div
          key={index}
          className={cn(
            "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-t border-line py-2.5 text-small first:border-t-0 first:pt-0",
            columns === 2 && "md:nth-2:border-t-0 md:nth-2:pt-0",
          )}
        >
          <dt className="text-fg-muted">{item.term}</dt>
          <dd className={cn("min-w-0 text-fg wrap-anywhere", item.isFigure && "type-figure")}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
