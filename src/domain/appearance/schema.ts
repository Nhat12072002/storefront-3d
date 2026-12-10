/**
 * The appearance of the store: every design token the admin can set, as one JSON document. The
 * database keeps it (StoreSetting "appearance"), the root layout turns it into CSS custom properties
 * (css.ts), and export/import moves it between stores. The schema is strict: a typo in an imported
 * file is an error, not a silently ignored key.
 *
 * Sizes are rem (16 px) unless the name says otherwise. Fluid values run from a 390 px screen
 * (`min`) to a 1440 px one (`max`), the two widths the store is designed at.
 */
import { z } from "zod";

import type { Hex } from "./color";
import { FONT_IDS } from "./fonts";

export const APPEARANCE_VERSION = 1;

export const TEMPLATE_IDS = ["measured", "dark-studio", "bright-gallery", "warm-analog", "signal", "cyanotype"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];
/** A template id, or "custom" once the tokens were changed by hand. */
export const BASE_IDS = [...TEMPLATE_IDS, "custom"] as const;
export type BaseId = (typeof BASE_IDS)[number];

export const MODES = ["light", "dark"] as const;
export type Mode = (typeof MODES)[number];

/**
 * The palette, by role. Names follow the CSS tokens of src/app/globals.css (`--color-stone`…), where
 * the ground utilities map them onto the role colours components use. "Light" and "dark" in the
 * status names mean "on the page grounds" and "on the bands": in a dark theme the page is dark.
 */
export const COLOR_TOKENS = [
  "stone",
  "surface",
  "ink",
  "inkMuted",
  "controlOnLight",
  "band",
  "inkRaised",
  "paper",
  "paperMuted",
  "controlOnDark",
  "blueprint",
  "blueprintStrong",
  "blueprintSoft",
  "blueprintMist",
  "onBlueprint",
  "successOnLight",
  "warningOnLight",
  "errorOnLight",
  "successOnDark",
  "warningOnDark",
  "errorOnDark",
] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];
export type ColorTokens = Record<ColorToken, Hex>;

export const TYPE_STEPS = [
  "label",
  "caption",
  "small",
  "body",
  "lead",
  "titleSm",
  "title",
  "headline",
  "display",
  "displayXl",
] as const;
export type TypeStep = (typeof TYPE_STEPS)[number];

export const WEIGHT_TOKENS = ["body", "medium", "label", "headline", "display", "displayXl"] as const;
export type WeightToken = (typeof WEIGHT_TOKENS)[number];

export const SPACE_TOKENS = ["margin", "gutter", "section", "sectionSm"] as const;
export type SpaceToken = (typeof SPACE_TOKENS)[number];

export const DURATION_TOKENS = ["fast", "base", "slow", "reveal", "draw"] as const;
export type DurationToken = (typeof DURATION_TOKENS)[number];

export const EASING_TOKENS = ["standard", "out", "in", "inOut", "draw"] as const;
export type EasingToken = (typeof EASING_TOKENS)[number];

export const BUTTON_SHAPES = ["corner", "pill"] as const;
export type ButtonShape = (typeof BUTTON_SHAPES)[number];

export const FIELD_STYLES = ["filled", "outlined"] as const;
export type FieldStyle = (typeof FIELD_STYLES)[number];

export const LABEL_CASES = ["upper", "none"] as const;
export type LabelCase = (typeof LABEL_CASES)[number];

export const RULE_WIDTHS = [1, 1.5, 2] as const;

/** Limits of every number, shared by the schema and the editor's inputs. */
export const LIMITS = {
  typeSize: { min: 0.5, max: 16 },
  lineHeight: { min: 0.8, max: 2.2 },
  tracking: { min: -0.1, max: 0.3 },
  weight: { min: 100, max: 900 },
  radiusXs: { min: 0, max: 16 },
  radiusSm: { min: 0, max: 32 },
  space: { min: 0, max: 20 },
  header: { min: 3.5, max: 6 },
  page: { min: 60, max: 120 },
  lineSubtle: { min: 4, max: 60 },
  lineStrong: { min: 10, max: 100 },
  duration: { min: 0, max: 5000 },
  stageShadow: { min: 0, max: 1.5 },
  stageExposure: { min: 0.6, max: 1.6 },
} as const;

const HEX_MESSAGE = "Use a six-digit hex colour, such as #2456d6.";

const hexSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^#[0-9a-f]{6}$/, HEX_MESSAGE)
  .transform((value) => value as Hex);

function bounded(limits: { min: number; max: number }) {
  return z.number().min(limits.min).max(limits.max);
}

const colorsSchema = z.strictObject(
  Object.fromEntries(COLOR_TOKENS.map((token) => [token, hexSchema])) as Record<ColorToken, typeof hexSchema>,
);

const fluidSchema = z
  .strictObject({ min: bounded(LIMITS.space), max: bounded(LIMITS.space) })
  .refine((value) => value.min <= value.max, { message: "The small-screen value cannot be larger than the wide-screen one." });

const typeStepSchema = z
  .strictObject({
    min: bounded(LIMITS.typeSize),
    max: bounded(LIMITS.typeSize),
    lineHeight: bounded(LIMITS.lineHeight),
    tracking: bounded(LIMITS.tracking),
  })
  .refine((value) => value.min <= value.max, { message: "The small-screen size cannot be larger than the wide-screen one." });

const weightSchema = z.number().int().min(LIMITS.weight.min).max(LIMITS.weight.max);

const easingSchema = z.tuple([
  z.number().min(0).max(1),
  z.number().min(-1).max(2),
  z.number().min(0).max(1),
  z.number().min(-1).max(2),
]);

const fontSchema = z.enum(FONT_IDS);

export const appearanceSchema = z.strictObject({
  version: z.literal(APPEARANCE_VERSION),
  template: z.enum(BASE_IDS),
  mode: z.enum(MODES),
  colors: colorsSchema,
  lines: z.strictObject({
    /** Percent of the text colour in a hairline. */
    subtle: z.number().int().min(LIMITS.lineSubtle.min).max(LIMITS.lineSubtle.max),
    strong: z.number().int().min(LIMITS.lineStrong.min).max(LIMITS.lineStrong.max),
    /** Px; every `border` of the store. */
    width: z.union([z.literal(RULE_WIDTHS[0]), z.literal(RULE_WIDTHS[1]), z.literal(RULE_WIDTHS[2])]),
  }),
  type: z.strictObject({
    display: fontSchema,
    text: fontSchema,
    mono: fontSchema,
    steps: z.strictObject(
      Object.fromEntries(TYPE_STEPS.map((step) => [step, typeStepSchema])) as Record<TypeStep, typeof typeStepSchema>,
    ),
    weights: z.strictObject(
      Object.fromEntries(WEIGHT_TOKENS.map((token) => [token, weightSchema])) as Record<WeightToken, typeof weightSchema>,
    ),
    labelCase: z.enum(LABEL_CASES),
  }),
  shape: z.strictObject({
    /** Px. */
    radiusXs: bounded(LIMITS.radiusXs),
    /** Px. */
    radiusSm: bounded(LIMITS.radiusSm),
    button: z.enum(BUTTON_SHAPES),
    field: z.enum(FIELD_STYLES),
  }),
  space: z.strictObject({
    margin: fluidSchema,
    gutter: fluidSchema,
    section: fluidSchema,
    sectionSm: fluidSchema,
    header: bounded(LIMITS.header),
    page: bounded(LIMITS.page),
  }),
  motion: z.strictObject({
    /** Milliseconds. */
    durations: z.strictObject(
      Object.fromEntries(DURATION_TOKENS.map((token) => [token, z.number().int().min(LIMITS.duration.min).max(LIMITS.duration.max)])) as Record<
        DurationToken,
        z.ZodNumber
      >,
    ),
    easings: z.strictObject(
      Object.fromEntries(EASING_TOKENS.map((token) => [token, easingSchema])) as Record<EasingToken, typeof easingSchema>,
    ),
    /** The whole store moves as it does for a visitor who asked for reduced motion. */
    reduceEffects: z.boolean(),
  }),
  /** The 3D stage: contact-shadow strength and the light rig's exposure, for dark or bright grounds. */
  stage: z.strictObject({
    shadow: bounded(LIMITS.stageShadow),
    exposure: bounded(LIMITS.stageExposure),
  }),
});

export type Appearance = z.output<typeof appearanceSchema>;
export type FluidValue = Appearance["space"]["margin"];
export type TypeStepValue = Appearance["type"]["steps"]["body"];
export type CubicBezier = Appearance["motion"]["easings"]["standard"];

/** A stored or imported appearance, checked: the appearance, or null when it does not fit the schema. */
export function parseAppearance(value: unknown): Appearance | null {
  const result = appearanceSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** JSON with keys in a fixed order, so two appearances compare by value. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function sameAppearance(a: Appearance, b: Appearance): boolean {
  return stableJson(a) === stableJson(b);
}
