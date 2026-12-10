import { clsx, type ClassValue } from "clsx";
import type { CSSProperties } from "react";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Token names of the design system (src/app/globals.css, docs/DESIGN.md). tailwind-merge only knows
 * Tailwind's default scale: without these lists it reads `text-display` as a colour and drops it
 * when `text-fg` follows, or keeps both `py-section` and `py-4`.
 */
const TYPE_STEPS = [
  "label",
  "caption",
  "small",
  "body",
  "lead",
  "title-sm",
  "title",
  "headline",
  "display",
  "display-xl",
];
const SPACING_TOKENS = ["margin", "gutter", "section", "section-sm", "header"];
const DURATION_TOKENS = ["fast", "base", "slow", "reveal", "draw"];
const Z_INDEX_TOKENS = ["raised", "sticky", "overlay", "modal", "toast", "skip"];
const ANIMATION_TOKENS = ["spin", "skeleton", "rise", "line-rise", "fade", "plot"];

const mergeClasses = extendTailwindMerge({
  extend: {
    theme: {
      text: TYPE_STEPS,
      spacing: SPACING_TOKENS,
      ease: ["standard", "draw"],
      container: ["page"],
      animate: ANIMATION_TOKENS,
      radius: ["xs", "sm", "button", "field"],
    },
    classGroups: {
      duration: [{ duration: DURATION_TOKENS }],
      z: [{ z: Z_INDEX_TOKENS }],
    },
  },
});

/** Merge conditional class names and resolve conflicting Tailwind utilities (last one wins). */
export function cn(...inputs: ClassValue[]): string {
  return mergeClasses(clsx(inputs));
}

/** CSS custom properties for a `style` prop (React's CSSProperties does not type `--*` keys). */
export function cssVars(variables: Record<`--${string}`, string | number>): CSSProperties {
  return variables as CSSProperties;
}

/** Clamp a number into the inclusive range [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** URL-safe slug: lowercase ASCII letters, digits and single hyphens. */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Narrowing helper for exhaustive switch statements. */
export function assertNever(value: never, message = "Unexpected value"): never {
  throw new Error(`${message}: ${String(value)}`);
}

/** Type guard that removes null/undefined in array filters. */
export function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

/** A count or a position as the drawings print it: at least two digits, so 5 becomes "05". */
export function padFigure(value: number): string {
  return String(value).padStart(2, "0");
}
