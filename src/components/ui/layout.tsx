import { createElement, type AriaAttributes, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type Ground = "stone" | "surface" | "ink" | "blueprint";

const GROUND_CLASSES: Record<Ground, string> = {
  stone: "ground-stone",
  surface: "ground-surface",
  ink: "ground-ink",
  blueprint: "ground-blueprint",
};

/** Utility class that paints a ground and swaps the role colours for it (see globals.css). */
export function groundClass(ground: Ground): string {
  return GROUND_CLASSES[ground];
}

type BlockTag = "div" | "section" | "header" | "footer" | "article" | "aside" | "nav" | "ul" | "ol";

export interface ContainerProps {
  as?: BlockTag;
  /** page: content max 96rem; full: edge to edge with the outer margins only. */
  size?: "page" | "full";
  className?: string;
  children: ReactNode;
}

/** Horizontal frame of every section: the wide outer margins and the page max width. */
export function Container({ as = "div", size = "page", className, children }: ContainerProps) {
  return createElement(
    as,
    { className: cn("mx-auto w-full px-margin", size === "page" && "max-w-page", className) },
    children,
  );
}

export interface GridProps {
  as?: BlockTag;
  className?: string;
  children: ReactNode;
}

/**
 * The column grid: 4 columns on phones, 8 from md, 12 from lg, gutter between. Children place
 * themselves with col-span-* / col-start-* (see the composition patterns in docs/DESIGN.md).
 */
export function Grid({ as = "div", className, children }: GridProps) {
  return createElement(
    as,
    { className: cn("grid grid-cols-4 gap-x-gutter md:grid-cols-8 lg:grid-cols-12", className) },
    children,
  );
}

export interface SectionProps extends Pick<AriaAttributes, "aria-labelledby" | "aria-label"> {
  as?: "section" | "div" | "article" | "aside" | "footer";
  ground?: Ground;
  /** Vertical rhythm: default for page sections, compact for bands, none when the content sets it. */
  spacing?: "default" | "compact" | "none";
  id?: string;
  className?: string;
  children: ReactNode;
}

const SPACING: Record<NonNullable<SectionProps["spacing"]>, string> = {
  default: "py-section",
  compact: "py-section-sm",
  none: "",
};

/** A full-width band on one ground. Name it with aria-labelledby pointing at its heading. */
export function Section({
  as = "section",
  ground = "stone",
  spacing = "default",
  id,
  className,
  children,
  ...aria
}: SectionProps) {
  return createElement(
    as,
    { id, "data-ground": ground, className: cn(GROUND_CLASSES[ground], SPACING[spacing], className), ...aria },
    children,
  );
}
