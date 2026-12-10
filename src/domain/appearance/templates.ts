/**
 * The complete looks the admin can start from. Each is a finished design: palette, type, shape,
 * spacing, motion and the 3D stage were set together, and every one passes WCAG 2.2 AA on every
 * ground (tests/unit/appearance-templates.test.ts). "Measured sound" is the store's own design and
 * the default; its values are the ones src/app/globals.css ships with.
 */
import type { Hex } from "./color";
import { scaleFluid, scaleSpace } from "./density";
import { buildPalette } from "./palette";
import { APPEARANCE_VERSION, type Appearance, type TemplateId, type TypeStep, type TypeStepValue } from "./schema";

const MEASURED_STEPS: Record<TypeStep, TypeStepValue> = {
  label: { min: 0.75, max: 0.75, lineHeight: 1.35, tracking: 0.08 },
  caption: { min: 0.8125, max: 0.8125, lineHeight: 1.45, tracking: 0 },
  small: { min: 0.875, max: 0.9375, lineHeight: 1.5, tracking: 0 },
  body: { min: 1, max: 1.0625, lineHeight: 1.6, tracking: 0 },
  lead: { min: 1.125, max: 1.375, lineHeight: 1.5, tracking: -0.005 },
  titleSm: { min: 1.25, max: 1.625, lineHeight: 1.25, tracking: -0.012 },
  title: { min: 1.625, max: 2.5, lineHeight: 1.12, tracking: -0.02 },
  headline: { min: 2.125, max: 4.25, lineHeight: 1.02, tracking: -0.032 },
  display: { min: 2.75, max: 7.5, lineHeight: 0.95, tracking: -0.042 },
  displayXl: { min: 3.5, max: 11.75, lineHeight: 0.88, tracking: -0.05 },
};

/** "Measured sound": the store as designed. Every value mirrors src/app/globals.css. */
export const DEFAULT_APPEARANCE: Appearance = {
  version: APPEARANCE_VERSION,
  template: "measured",
  mode: "light",
  colors: {
    stone: "#dfdedb",
    surface: "#d3d2ce",
    ink: "#26251e",
    inkMuted: "#58564f",
    controlOnLight: "#66645d",
    band: "#26251e",
    inkRaised: "#33322a",
    paper: "#f2f1ed",
    paperMuted: "#a3a199",
    controlOnDark: "#8d8b84",
    blueprint: "#2456d6",
    blueprintStrong: "#1e47b8",
    blueprintSoft: "#8fa8f2",
    blueprintMist: "#dfe4f6",
    onBlueprint: "#f2f1ed",
    successOnLight: "#36603a",
    warningOnLight: "#7d4b00",
    errorOnLight: "#93331d",
    successOnDark: "#8fc28f",
    warningOnDark: "#dcb15e",
    errorOnDark: "#e9a48d",
  },
  lines: { subtle: 16, strong: 40, width: 1 },
  type: {
    display: "reddit-sans",
    text: "reddit-sans",
    mono: "reddit-mono",
    steps: MEASURED_STEPS,
    weights: { body: 400, medium: 500, label: 450, headline: 300, display: 300, displayXl: 250 },
    labelCase: "upper",
  },
  shape: { radiusXs: 2, radiusSm: 4, button: "corner", field: "filled" },
  space: {
    margin: { min: 1.25, max: 4 },
    gutter: { min: 0.75, max: 1.5 },
    section: { min: 4.5, max: 10.5 },
    sectionSm: { min: 3, max: 6 },
    header: 4.5,
    page: 96,
  },
  motion: {
    durations: { fast: 140, base: 240, slow: 420, reveal: 1000, draw: 1400 },
    easings: {
      standard: [0.2, 0, 0, 1],
      out: [0.16, 1, 0.3, 1],
      in: [0.7, 0, 0.84, 0],
      inOut: [0.65, 0, 0.35, 1],
      draw: [0.45, 0, 0.1, 1],
    },
    reduceEffects: false,
  },
  stage: { shadow: 1, exposure: 1 },
};

/** Steps with other tracking and line height on the display sizes (serifs want less squeeze). */
function withDisplaySteps(overrides: Partial<Record<TypeStep, Partial<TypeStepValue>>>): Record<TypeStep, TypeStepValue> {
  const entries = (Object.keys(MEASURED_STEPS) as TypeStep[]).map((step) => [step, { ...MEASURED_STEPS[step], ...overrides[step] }]);
  return Object.fromEntries(entries) as Record<TypeStep, TypeStepValue>;
}

function palette(mode: Appearance["mode"], ground: Hex, accent: Hex): Appearance["colors"] {
  return buildPalette({ mode, ground, accent });
}

const DARK_STUDIO: Appearance = {
  ...DEFAULT_APPEARANCE,
  template: "dark-studio",
  mode: "dark",
  colors: palette("dark", "#1a1917", "#6f8cff"),
  lines: { subtle: 14, strong: 36, width: 1 },
  type: {
    ...DEFAULT_APPEARANCE.type,
    display: "geist",
    text: "geist",
    mono: "geist-mono",
    steps: withDisplaySteps({
      label: { tracking: 0.1 },
      headline: { tracking: -0.036 },
      display: { tracking: -0.045 },
      displayXl: { tracking: -0.055 },
    }),
    weights: { body: 400, medium: 500, label: 450, headline: 340, display: 320, displayXl: 300 },
  },
  shape: { radiusXs: 4, radiusSm: 10, button: "pill", field: "outlined" },
  motion: {
    ...DEFAULT_APPEARANCE.motion,
    durations: { fast: 160, base: 280, slow: 480, reveal: 1200, draw: 1600 },
  },
  stage: { shadow: 0.6, exposure: 1.18 },
};

const BRIGHT_GALLERY: Appearance = {
  ...DEFAULT_APPEARANCE,
  template: "bright-gallery",
  mode: "light",
  colors: { ...palette("light", "#f6f5f1", "#cf3f1a"), surface: "#ecebe6" },
  lines: { subtle: 12, strong: 34, width: 1 },
  type: {
    ...DEFAULT_APPEARANCE.type,
    display: "newsreader",
    text: "hanken-grotesk",
    mono: "jetbrains-mono",
    steps: withDisplaySteps({
      label: { tracking: 0.12, min: 0.6875, max: 0.6875 },
      title: { tracking: -0.012, lineHeight: 1.15 },
      headline: { tracking: -0.018, lineHeight: 1.04 },
      display: { tracking: -0.024, lineHeight: 0.98 },
      displayXl: { tracking: -0.03, lineHeight: 0.92 },
    }),
    weights: { body: 400, medium: 500, label: 400, headline: 340, display: 300, displayXl: 280 },
  },
  shape: { radiusXs: 0, radiusSm: 0, button: "corner", field: "outlined" },
  space: scaleSpace(DEFAULT_APPEARANCE.space, 1.25),
  motion: {
    ...DEFAULT_APPEARANCE.motion,
    durations: { fast: 160, base: 280, slow: 520, reveal: 1300, draw: 1800 },
    easings: { ...DEFAULT_APPEARANCE.motion.easings, out: [0.22, 1, 0.36, 1] },
  },
  stage: { shadow: 1.1, exposure: 1 },
};

const WARM_ANALOG: Appearance = {
  ...DEFAULT_APPEARANCE,
  template: "warm-analog",
  mode: "light",
  colors: palette("light", "#ebe1cd", "#c4561c"),
  lines: { subtle: 18, strong: 44, width: 1 },
  type: {
    ...DEFAULT_APPEARANCE.type,
    display: "fraunces",
    text: "hanken-grotesk",
    mono: "ibm-plex-mono",
    steps: withDisplaySteps({
      lead: { lineHeight: 1.55 },
      title: { tracking: -0.015 },
      headline: { tracking: -0.022, lineHeight: 1.04 },
      display: { tracking: -0.03, lineHeight: 0.98 },
      displayXl: { tracking: -0.036, lineHeight: 0.92 },
    }),
    weights: { body: 400, medium: 500, label: 400, headline: 380, display: 340, displayXl: 300 },
  },
  shape: { radiusXs: 6, radiusSm: 14, button: "corner", field: "filled" },
  motion: {
    ...DEFAULT_APPEARANCE.motion,
    durations: { fast: 180, base: 300, slow: 540, reveal: 1200, draw: 1700 },
    easings: { ...DEFAULT_APPEARANCE.motion.easings, standard: [0.3, 0, 0.1, 1], out: [0.25, 1, 0.4, 1] },
  },
  stage: { shadow: 1.1, exposure: 0.96 },
};

const SIGNAL: Appearance = {
  ...DEFAULT_APPEARANCE,
  template: "signal",
  mode: "light",
  colors: { ...palette("light", "#f4f4f1", "#e10600"), ink: "#0c0c0c", band: "#0c0c0c", inkRaised: "#1f1f1f" },
  lines: { subtle: 26, strong: 78, width: 2 },
  type: {
    ...DEFAULT_APPEARANCE.type,
    display: "space-grotesk",
    text: "space-grotesk",
    mono: "space-mono",
    // A heavy grotesk sets wider than the shipped face: the largest size is semibold, tighter and
    // a step smaller, so the hero headline clears the drawing's callouts beside it, and a little
    // more leading keeps the lines below it where the hero's layout expects them.
    steps: withDisplaySteps({
      label: { tracking: 0.06 },
      title: { tracking: -0.025, lineHeight: 1.08 },
      headline: { tracking: -0.038, lineHeight: 0.98 },
      display: { tracking: -0.045, lineHeight: 0.92 },
      displayXl: { max: 10.4, tracking: -0.066, lineHeight: 0.92 },
    }),
    weights: { body: 400, medium: 600, label: 400, headline: 600, display: 650, displayXl: 600 },
  },
  shape: { radiusXs: 0, radiusSm: 0, button: "corner", field: "outlined" },
  space: scaleSpace(DEFAULT_APPEARANCE.space, 0.85),
  motion: {
    ...DEFAULT_APPEARANCE.motion,
    durations: { fast: 100, base: 160, slow: 280, reveal: 700, draw: 900 },
    easings: { ...DEFAULT_APPEARANCE.motion.easings, standard: [0.3, 0, 0, 1], out: [0.1, 1, 0.2, 1] },
  },
  stage: { shadow: 1.25, exposure: 1.04 },
};

const CYANOTYPE: Appearance = {
  ...DEFAULT_APPEARANCE,
  template: "cyanotype",
  mode: "dark",
  colors: palette("dark", "#13295c", "#f2c14e"),
  lines: { subtle: 22, strong: 52, width: 1 },
  type: {
    ...DEFAULT_APPEARANCE.type,
    mono: "jetbrains-mono",
    steps: withDisplaySteps({ label: { tracking: 0.1 } }),
    weights: { body: 400, medium: 500, label: 420, headline: 300, display: 280, displayXl: 250 },
  },
  shape: { radiusXs: 0, radiusSm: 2, button: "corner", field: "outlined" },
  space: { ...DEFAULT_APPEARANCE.space, gutter: scaleFluid(DEFAULT_APPEARANCE.space.gutter, 1.1) },
  stage: { shadow: 0.5, exposure: 1.2 },
};

export interface AppearanceTemplate {
  id: TemplateId;
  name: string;
  /** One sentence on the look, shown under its preview. */
  description: string;
  appearance: Appearance;
}

export const APPEARANCE_TEMPLATES: readonly AppearanceTemplate[] = [
  {
    id: "measured",
    name: "Measured sound",
    description: "The store as drawn: warm stone sheets, ink type and one blueprint blue.",
    appearance: DEFAULT_APPEARANCE,
  },
  {
    id: "dark-studio",
    name: "Dark studio",
    description: "The studio after hours: graphite grounds, bone type and a cool key light on the products.",
    appearance: DARK_STUDIO,
  },
  {
    id: "bright-gallery",
    name: "Bright gallery",
    description: "White walls and room to breathe: an editorial serif, hard edges and a vermilion mark.",
    appearance: BRIGHT_GALLERY,
  },
  {
    id: "warm-analog",
    name: "Warm analog",
    description: "Cream paper, walnut type and an amber dial, set in a soft serif like a 1970s catalogue.",
    appearance: WARM_ANALOG,
  },
  {
    id: "signal",
    name: "Signal",
    description: "Black on white with heavy rules, bold grotesk headlines and one signal red.",
    appearance: SIGNAL,
  },
  {
    id: "cyanotype",
    name: "Cyanotype",
    description: "The drawing itself: white lines on Prussian blue, with a sun-yellow accent.",
    appearance: CYANOTYPE,
  },
];

const TEMPLATES_BY_ID = new Map(APPEARANCE_TEMPLATES.map((template) => [template.id, template]));

export function getTemplate(id: TemplateId): AppearanceTemplate {
  const template = TEMPLATES_BY_ID.get(id);
  if (!template) throw new Error(`Unknown appearance template: ${id}`);
  return template;
}
