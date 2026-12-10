/**
 * The words of seasonal effects: the seasons, what an effect draws, how much of it, the schedule
 * modes and the kinds of page. Plain constants with no imports, so the store's client code (the
 * stage, a preview kept in the tab) can check a value without loading the schema's validator.
 */

/** In order of precedence: when two windows overlap, the earlier one shows. */
export const SEASON_IDS = ["black-friday", "tet", "mid-autumn", "christmas", "new-year", "valentine", "halloween"] as const;
export type SeasonId = (typeof SEASON_IDS)[number];

/** What draws on the page. "none" keeps the ribbon and the accent without an effect. */
export const EFFECT_KINDS = ["blossoms", "lanterns", "snow", "confetti", "hearts", "bats", "tags", "none"] as const;
export type EffectKind = (typeof EFFECT_KINDS)[number];

export const INTENSITIES = ["subtle", "lively", "festive"] as const;
export type Intensity = (typeof INTENSITIES)[number];

/** auto: on during its window each year; on and off: forced, whatever the date. */
export const SCHEDULE_MODES = ["auto", "on", "off"] as const;
export type ScheduleMode = (typeof SCHEDULE_MODES)[number];

/** Where an effect may show. Checkout and the admin only when chosen: they are for work. */
export const PAGE_GROUPS = ["home", "shop", "product", "content", "account", "cart", "checkout", "admin"] as const;
export type PageGroup = (typeof PAGE_GROUPS)[number];
export const OPT_IN_PAGE_GROUPS: readonly PageGroup[] = ["checkout", "admin"];

export const SEASON_LIMITS = {
  leadDays: { min: 0, max: 45 },
  lagDays: { min: 0, max: 20 },
  ribbonText: 90,
  linkLabel: 28,
  href: 200,
} as const;
