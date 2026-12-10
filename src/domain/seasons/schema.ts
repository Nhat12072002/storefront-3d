/**
 * Seasonal effects: the holidays the store can dress up for, and what each one does. One JSON
 * document (StoreSetting "seasons") holds every season's settings; the admin edits it, the store
 * reads it through a cached read and decides which season is on (calendar.ts).
 *
 * Text a person types (the ribbon) is stored as plain text and rendered by React, so it is escaped;
 * a link is a path inside the store or an https address, never a script URL.
 */
import { z } from "zod";

import type { Hex } from "@/domain/appearance/color";

import {
  EFFECT_KINDS,
  INTENSITIES,
  PAGE_GROUPS,
  SCHEDULE_MODES,
  SEASON_IDS,
  SEASON_LIMITS,
  type PageGroup,
  type SeasonId,
} from "./kinds";
import { isSafeHref } from "./links";

export * from "./kinds";
export { isSafeHref };

export const SEASONS_VERSION = 1;

const hexSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^#[0-9a-f]{6}$/, "Use a six-digit hex colour, such as #c8102e.")
  .transform((value) => value as Hex);

const ribbonSchema = z
  .strictObject({
    enabled: z.boolean(),
    text: z.string().trim().max(SEASON_LIMITS.ribbonText, `Keep the ribbon under ${SEASON_LIMITS.ribbonText} characters.`),
    linkLabel: z.string().trim().max(SEASON_LIMITS.linkLabel, `Keep the link under ${SEASON_LIMITS.linkLabel} characters.`),
    href: z
      .string()
      .trim()
      .max(SEASON_LIMITS.href)
      .refine((value) => value === "" || isSafeHref(value), "Use a path in the store, such as /shop, or an https address."),
  })
  .superRefine((ribbon, context) => {
    if (ribbon.enabled && ribbon.text === "") context.addIssue({ code: "custom", path: ["text"], message: "Write the ribbon's text, or switch the ribbon off." });
    if ((ribbon.linkLabel === "") !== (ribbon.href === "")) {
      context.addIssue({ code: "custom", path: [ribbon.href === "" ? "href" : "linkLabel"], message: "A link needs both its words and where it goes." });
    }
  });

const pagesSchema = z.strictObject(
  Object.fromEntries(PAGE_GROUPS.map((group) => [group, z.boolean()])) as Record<PageGroup, z.ZodBoolean>,
);

export const seasonSchema = z.strictObject({
  mode: z.enum(SCHEDULE_MODES),
  /** Days before the holiday the season starts. */
  leadDays: z.number().int().min(SEASON_LIMITS.leadDays.min).max(SEASON_LIMITS.leadDays.max),
  /** Days after the holiday it lasts. */
  lagDays: z.number().int().min(SEASON_LIMITS.lagDays.min).max(SEASON_LIMITS.lagDays.max),
  effect: z.enum(EFFECT_KINDS),
  intensity: z.enum(INTENSITIES),
  /** The effect's colour. Where it would barely show on the ground, the store draws the nearest shade that does. */
  tint: hexSchema,
  ribbon: ribbonSchema,
  /** While on, the store's accent takes this hue (rebuilt to keep every pair at AA). */
  accent: z.strictObject({ enabled: z.boolean(), color: hexSchema }),
  pages: pagesSchema,
});
export type Season = z.output<typeof seasonSchema>;

export const seasonsSchema = z.strictObject({
  version: z.literal(SEASONS_VERSION),
  seasons: z.strictObject(Object.fromEntries(SEASON_IDS.map((id) => [id, seasonSchema])) as Record<SeasonId, typeof seasonSchema>),
});
export type SeasonSettings = z.output<typeof seasonsSchema>;

/** The value with every object's keys in order, so two equal documents print alike. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical((value as Record<string, unknown>)[key])]));
  }
  return value;
}

/** True when `a` and `b` hold the same settings, whatever order their keys were written in. */
export function sameSeasonSettings(a: SeasonSettings, b: SeasonSettings): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

export function parseSeasonSettings(value: unknown): SeasonSettings | null {
  const result = seasonsSchema.safeParse(value);
  return result.success ? result.data : null;
}
