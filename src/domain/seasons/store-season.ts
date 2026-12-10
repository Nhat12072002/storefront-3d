/**
 * What the store needs of the season that shows: plain data for the page (where it shows, the
 * effect and its ink, the ribbon) and the accent's colours. The server computes it from the saved
 * settings (fitting.ts). The admin computes one for a preview; the store keeps that one in the tab
 * and reads it back with readStoreSeason, so the stage never uses a value it has not checked.
 *
 * Only plain constants are imported: the store's client code reads this module.
 */
import type { Hex } from "@/domain/appearance/color";

import { ACCENT_TOKENS, type SeasonAccent } from "./accent";
import type { SeasonSource } from "./calendar";
import {
  EFFECT_KINDS,
  INTENSITIES,
  PAGE_GROUPS,
  SEASON_IDS,
  SEASON_LIMITS,
  type EffectKind,
  type Intensity,
  type PageGroup,
  type SeasonId,
} from "./kinds";
import { isSafeHref } from "./links";

export interface StoreRibbon {
  text: string;
  link: { label: string; href: string } | null;
}

/** Scheduled by date, forced on in the admin, or an administrator's preview in this tab. */
export type StoreSeasonSource = SeasonSource | "preview";

export interface StoreSeason {
  id: SeasonId;
  name: string;
  source: StoreSeasonSource;
  effect: EffectKind;
  intensity: Intensity;
  /** The effect's colour, fitted to the page's ground. */
  ink: Hex;
  /** The kinds of page it shows on. */
  pages: PageGroup[];
  ribbon: StoreRibbon | null;
  /** The accent while it shows, or null when the store keeps its own. */
  accent: SeasonAccent | null;
}

const SOURCES: readonly StoreSeasonSource[] = ["scheduled", "forced", "preview"];
const NAME_LIMIT = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

function isHex(value: unknown): value is Hex {
  return typeof value === "string" && /^#[0-9a-f]{6}$/.test(value);
}

function isText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim() !== "" && value.length <= limit;
}

/** The ribbon, null for none, or undefined when `value` is not one. */
function readRibbon(value: unknown): StoreRibbon | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || !isText(value.text, SEASON_LIMITS.ribbonText)) return undefined;
  if (value.link === null) return { text: value.text, link: null };
  const link = value.link;
  if (!isRecord(link) || !isText(link.label, SEASON_LIMITS.linkLabel)) return undefined;
  if (!isText(link.href, SEASON_LIMITS.href) || !isSafeHref(link.href)) return undefined;
  return { text: value.text, link: { label: link.label, href: link.href } };
}

/** The accent, null for none, or undefined when `value` is not one. */
function readAccent(value: unknown): SeasonAccent | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || !isRecord(value.colors)) return undefined;
  const { colors, scheme } = value;
  if (!ACCENT_TOKENS.every((token) => isHex(colors[token])) || (scheme !== "dark" && scheme !== "light")) return undefined;
  return { colors: Object.fromEntries(ACCENT_TOKENS.map((token) => [token, colors[token]])) as SeasonAccent["colors"], scheme };
}

/** `value` as a StoreSeason when every field checks out, or null. */
export function readStoreSeason(value: unknown): StoreSeason | null {
  if (!isRecord(value)) return null;
  const { id, name, source, effect, intensity, ink, pages } = value;
  if (!isOneOf(SEASON_IDS, id) || !isText(name, NAME_LIMIT) || !isOneOf(SOURCES, source)) return null;
  if (!isOneOf(EFFECT_KINDS, effect) || !isOneOf(INTENSITIES, intensity) || !isHex(ink)) return null;
  if (!Array.isArray(pages) || !pages.every((group) => isOneOf(PAGE_GROUPS, group))) return null;
  const ribbon = readRibbon(value.ribbon);
  const accent = readAccent(value.accent);
  if (ribbon === undefined || accent === undefined) return null;
  return { id, name, source, effect, intensity, ink, pages: [...new Set(pages as PageGroup[])], ribbon, accent };
}
