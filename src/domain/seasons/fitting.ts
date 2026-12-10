/**
 * A season fitted to the store's appearance, as the store shows it. The effect's ink and the
 * accent follow the saved appearance: a gold petal that would vanish on a pale ground is walked
 * darker along its own hue until it stands out (3:1, the WCAG figure for graphics), and the accent
 * is rebuilt with the same rules as the editor's palette, so every pair still passes AA while a
 * season is on. The server runs it for the store and the admin for a preview, so both agree.
 */
import {
  AA_NON_TEXT,
  adjustForContrast,
  contrastChecks,
  contrastRatio,
  isDark,
  withAccent,
  type Appearance,
  type Hex,
} from "@/domain/appearance";

import { ACCENT_TOKENS, type SeasonAccent } from "./accent";
import { SEASON_INFO } from "./defaults";
import { PAGE_GROUPS, type Season, type SeasonId } from "./schema";
import type { StoreRibbon, StoreSeason, StoreSeasonSource } from "./store-season";

/** `tint`, or the nearest shade of it that reads at 3:1 on `ground`. */
export function effectInk(tint: Hex, ground: Hex): Hex {
  if (contrastRatio(tint, ground) >= AA_NON_TEXT) return tint;
  return adjustForContrast(tint, [ground], AA_NON_TEXT, isDark(ground) ? "lighter" : "darker");
}

/**
 * The appearance with the season's accent, or null when it would fail a contrast pair (a custom
 * palette the rules cannot rebuild around): the store then keeps its own accent.
 */
export function seasonAppearance(appearance: Appearance, accent: Hex): Appearance | null {
  const seasonal = { ...appearance, colors: withAccent(appearance.colors, accent, appearance.mode) };
  return contrastChecks(seasonal).every((check) => check.passes) ? seasonal : null;
}

/** The accent family the store takes while the season shows, or null (see seasonAppearance). */
export function seasonAccent(appearance: Appearance, color: Hex): SeasonAccent | null {
  const seasonal = seasonAppearance(appearance, color);
  if (!seasonal) return null;
  return {
    colors: Object.fromEntries(ACCENT_TOKENS.map((token) => [token, seasonal.colors[token]])) as SeasonAccent["colors"],
    scheme: isDark(seasonal.colors.blueprint) ? "dark" : "light",
  };
}

function storeRibbon(ribbon: Season["ribbon"]): StoreRibbon | null {
  if (!ribbon.enabled || ribbon.text === "") return null;
  return { text: ribbon.text, link: ribbon.href && ribbon.linkLabel ? { label: ribbon.linkLabel, href: ribbon.href } : null };
}

export interface SeasonToShow {
  id: SeasonId;
  season: Season;
  source: StoreSeasonSource;
}

export function toStoreSeason({ id, season, source }: SeasonToShow, appearance: Appearance): StoreSeason {
  return {
    id,
    name: SEASON_INFO[id].name,
    source,
    effect: season.effect,
    intensity: season.intensity,
    ink: effectInk(season.tint, appearance.colors.stone),
    pages: PAGE_GROUPS.filter((group) => season.pages[group]),
    ribbon: storeRibbon(season.ribbon),
    accent: season.accent.enabled ? seasonAccent(appearance, season.accent.color) : null,
  };
}
