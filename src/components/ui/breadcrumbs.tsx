import Link from "next/link";
import { Fragment } from "react";

import { cn } from "@/lib/utils";

export interface BreadcrumbItem {
  label: string;
  /** Omit on the last item: it is the current page. Build with routes.*. */
  href?: string;
}

export interface BreadcrumbsProps {
  items: readonly BreadcrumbItem[];
  className?: string;
}

/** Path to the current page in mono labels: "Shop / Headphones / Sotto One". */
export function Breadcrumbs({ items, className }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="type-label flex flex-wrap items-center gap-x-2 text-fg-muted">
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;
          return (
            <Fragment key={`${item.label}-${index}`}>
              <li className="flex min-w-0 items-center">
                {item.href && !isCurrent ? (
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 items-center transition-colors duration-base hover:text-fg"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span aria-current={isCurrent ? "page" : undefined} className={cn("truncate", isCurrent && "text-fg")}>
                    {item.label}
                  </span>
                )}
              </li>
              {isCurrent ? null : (
                <li aria-hidden="true" className="text-line-strong">
                  /
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
