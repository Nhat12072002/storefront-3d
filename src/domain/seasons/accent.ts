/**
 * A season's accent as CSS. While a season shows, the store's accent family (the "blueprint"
 * tokens) can take the season's hue; fitting.ts computes the colours from the saved appearance and
 * this writes them as one rule, scoped so it applies only while the season shows on a store page
 * and never in the admin, which keeps the shipped design.
 *
 * No imports but types: the store's preview builds the same rule in the browser from colours it
 * has checked, so a value kept in the tab never reaches the stylesheet as text.
 */
import type { Hex } from "@/domain/appearance/color";

import type { SeasonId } from "./kinds";

/** The tokens an accent replaces and their custom properties (src/domain/appearance/css.ts). */
export const ACCENT_VARIABLES = {
  blueprint: "--color-blueprint",
  blueprintStrong: "--color-blueprint-strong",
  blueprintSoft: "--color-blueprint-soft",
  blueprintMist: "--color-blueprint-mist",
  onBlueprint: "--color-on-blueprint",
} as const;

export type AccentToken = keyof typeof ACCENT_VARIABLES;
export const ACCENT_TOKENS = Object.keys(ACCENT_VARIABLES) as AccentToken[];

export interface SeasonAccent {
  colors: Readonly<Record<AccentToken, Hex>>;
  /** color-scheme of the accent band: native controls and scrollbars on it. */
  scheme: "dark" | "light";
}

/**
 * The store's root while `id` shows, never the admin. The saved season's rule steps aside while
 * an administrator previews one (`data-season-preview`), so a preview of the same season without
 * its accent shows without it.
 */
export function seasonScopeSelector(id: SeasonId, preview = false): string {
  const state = preview ? "[data-season-preview]" : ":not([data-season-preview])";
  return `:root[data-season="${id}"]${state}:not([data-area="admin"])`;
}

export function seasonAccentCss(id: SeasonId, accent: SeasonAccent, preview = false): string {
  const declarations = ACCENT_TOKENS.map((token) => `${ACCENT_VARIABLES[token]}:${accent.colors[token]}`);
  declarations.push(`--scheme-accent:${accent.scheme}`);
  return `${seasonScopeSelector(id, preview)}{${declarations.join(";")}}`;
}
