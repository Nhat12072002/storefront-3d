import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const INDEX_DIGITS = 2;

export interface AccordionItemData {
  /** Stable id (used for the key and as an anchor target). */
  id: string;
  title: ReactNode;
  content: ReactNode;
}

export interface AccordionProps {
  items: readonly AccordionItemData[];
  /** Shared `name`: opening one item closes the others. Omit to let several stay open. */
  name?: string;
  /** Ids open on first render. */
  defaultOpenIds?: readonly string[];
  /** Mono numbers before the titles (FAQ, steps). */
  isNumbered?: boolean;
  /**
   * Wrap titles in a heading of this level when the page outline needs them (FAQ sections).
   * Omitted: plain text, which some screen readers announce more cleanly inside a summary.
   */
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

/**
 * Disclosure list on native <details>: keyboard, screen readers, find-in-page and no-JavaScript all
 * work, and the content is in the HTML for search engines. Height animates where the browser
 * supports ::details-content (globals.css); elsewhere it opens at once.
 */
export function Accordion({
  items,
  name,
  defaultOpenIds = [],
  isNumbered = false,
  headingLevel,
  className,
}: AccordionProps) {
  const Title = headingLevel ? (`h${headingLevel}` as const) : "span";

  return (
    <div className={cn("border-b border-line", className)}>
      {items.map((item, index) => (
        <details
          key={item.id}
          id={item.id}
          name={name}
          open={defaultOpenIds.includes(item.id) || undefined}
          className="accordion-item group border-t border-line"
        >
          <summary className="flex min-h-11 list-none items-baseline gap-5 py-5 transition-colors duration-base hover:text-accent md:py-6 [&::-webkit-details-marker]:hidden">
            {isNumbered ? (
              <span className="type-figure shrink-0 text-small text-fg-muted">
                {String(index + 1).padStart(INDEX_DIGITS, "0")}
              </span>
            ) : null}
            <Title className="flex-1 text-title-sm font-light">{item.title}</Title>
            <span aria-hidden="true" className="relative size-4 shrink-0 self-center">
              <span className="absolute inset-x-0 top-1/2 h-px bg-current" />
              <span className="absolute inset-y-0 left-1/2 w-px bg-current transition-transform duration-slow ease-out group-open:scale-y-0" />
            </span>
          </summary>
          <div className={cn("max-w-prose pb-7 text-body text-fg-muted", isNumbered && "pl-11")}>{item.content}</div>
        </details>
      ))}
    </div>
  );
}
