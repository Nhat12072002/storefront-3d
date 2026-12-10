import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  /** What is missing, plainly: "No orders match these filters". */
  title: string;
  /** One or two sentences: why, and what to do. */
  description?: ReactNode;
  /** The way forward: a TextLink ("Clear all filters") or a ButtonLink ("Add a product"). */
  action?: ReactNode;
  /** A small mono line above the title. "Nothing to show" by default. */
  label?: string;
  className?: string;
}

/**
 * The empty frame of a list or a panel, drawn with the dashed line a technical drawing uses for
 * what is not there. Not a heading: it sits inside sections at any depth.
 */
export function EmptyState({ title, description, action, label = "Nothing to show", className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-3 border border-dashed border-line-strong px-6 py-10 md:px-10 md:py-14",
        className,
      )}
    >
      <p className="type-label text-fg-muted">{label}</p>
      <p className="max-w-[36ch] text-title-sm text-fg">{title}</p>
      {description ? <p className="max-w-[56ch] text-small text-fg-muted">{description}</p> : null}
      {action ? <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">{action}</div> : null}
    </div>
  );
}
