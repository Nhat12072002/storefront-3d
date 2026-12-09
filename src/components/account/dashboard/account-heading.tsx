import type { ReactNode, Ref } from "react";

import { cn, padFigure } from "@/lib/utils";

export interface AccountHeadingProps {
  title: ReactNode;
  /**
   * Only when something on the page is labelled by the heading. Unique per page instance: pages left
   * behind stay in the document in a hidden Activity, so a shared id would name the wrong heading.
   */
  id?: string;
  /**
   * Only for a page that moves focus to the heading once the control just used is gone. The heading
   * then takes focus from script, without a ring, and stays out of the Tab order.
   */
  ref?: Ref<HTMLHeadingElement>;
  /** A count beside the title, as the drawings print it: "12 placed". */
  figure?: { value: number; label: string };
  className?: string;
}

/** The display heading of an account page, with its count in mono figures beside it. */
export function AccountHeading({ title, id, ref, figure, className }: AccountHeadingProps) {
  return (
    <h1
      ref={ref}
      id={id}
      tabIndex={ref ? -1 : undefined}
      data-focus-target={ref ? "" : undefined}
      className={cn("flex flex-wrap items-baseline gap-x-4 gap-y-2 text-display", className)}
    >
      {title}
      {figure ? (
        <span className="type-label text-fg-muted">
          <span className="type-figure text-fg">{padFigure(figure.value)}</span> {figure.label}
        </span>
      ) : null}
    </h1>
  );
}
