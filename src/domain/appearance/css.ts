/**
 * Appearance → CSS custom properties. The names are the tokens of src/app/globals.css, so the
 * declarations replace the shipped values wherever they apply: on the store's root (the root layout's
 * <style>), or on one element (the admin's live preview, through a `style` prop). Every value comes
 * from the validated schema (hex colours, bounded numbers, font ids), so nothing a person typed
 * reaches the stylesheet as text.
 */
import { isDark } from "./color";
import { clampWeight, fontStack } from "./fonts";
import { fluidClamp, formatNumber } from "./fluid";
import {
  COLOR_TOKENS,
  DURATION_TOKENS,
  EASING_TOKENS,
  TYPE_STEPS,
  type Appearance,
  type ColorToken,
  type CubicBezier,
  type DurationToken,
  type EasingToken,
  type TypeStep,
} from "./schema";

export type CssVariables = Record<`--${string}`, string>;

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

export const COLOR_VARIABLES = Object.fromEntries(
  COLOR_TOKENS.map((token) => [token, `--color-${kebab(token)}`]),
) as Record<ColorToken, `--color-${string}`>;

/** "titleSm" → "title-sm": the Tailwind step names. */
export const TYPE_STEP_NAMES = Object.fromEntries(TYPE_STEPS.map((step) => [step, kebab(step)])) as Record<TypeStep, string>;

const DURATION_VARIABLES: Record<DurationToken, `--${string}`> = {
  fast: "--transition-duration-fast",
  base: "--transition-duration-base",
  slow: "--transition-duration-slow",
  reveal: "--transition-duration-reveal",
  draw: "--transition-duration-draw",
};

const EASING_VARIABLES: Record<EasingToken, `--${string}`> = {
  standard: "--ease-standard",
  out: "--ease-out",
  in: "--ease-in",
  inOut: "--ease-in-out",
  draw: "--ease-draw",
};

/** A pill: any radius past half the tallest button. */
const PILL_RADIUS_PX = 999;

export function cubicBezier(curve: CubicBezier): string {
  return `cubic-bezier(${curve.map((value) => formatNumber(value, 3)).join(", ")})`;
}

function px(value: number): string {
  return `${formatNumber(value, 2)}px`;
}

function colorVariables(appearance: Appearance): CssVariables {
  const variables: CssVariables = {};
  for (const token of COLOR_TOKENS) variables[COLOR_VARIABLES[token]] = appearance.colors[token];
  const { stone, band, blueprint } = appearance.colors;
  variables["--scheme-page"] = isDark(stone) ? "dark" : "light";
  variables["--scheme-band"] = isDark(band) ? "dark" : "light";
  variables["--scheme-accent"] = isDark(blueprint) ? "dark" : "light";
  variables["--line-alpha"] = `${appearance.lines.subtle}%`;
  variables["--line-strong-alpha"] = `${appearance.lines.strong}%`;
  variables["--rule-width"] = px(appearance.lines.width);
  // globals.css derives these on :root, where a custom property is resolved once. Declaring them
  // again lets an element that carries the variables (the admin's live preview) resolve its own.
  variables["--default-border-width"] = px(appearance.lines.width);
  variables["--color-scrim"] = `color-mix(in srgb, ${band} 56%, transparent)`;
  return variables;
}

function typeVariables({ type }: Appearance): CssVariables {
  const variables: CssVariables = {
    "--font-display": fontStack(type.display),
    "--font-text": fontStack(type.text),
    "--font-code": fontStack(type.mono),
    "--weight-body": String(clampWeight(type.text, type.weights.body)),
    "--font-weight-medium": String(clampWeight(type.text, type.weights.medium)),
    "--weight-label": String(clampWeight(type.mono, type.weights.label)),
    "--text-headline--font-weight": String(clampWeight(type.display, type.weights.headline)),
    "--text-display--font-weight": String(clampWeight(type.display, type.weights.display)),
    "--text-display-xl--font-weight": String(clampWeight(type.display, type.weights.displayXl)),
    "--label-case": type.labelCase === "upper" ? "uppercase" : "none",
  };
  for (const step of TYPE_STEPS) {
    const name = TYPE_STEP_NAMES[step];
    const value = type.steps[step];
    variables[`--text-${name}`] = fluidClamp(value.min, value.max);
    variables[`--text-${name}--line-height`] = formatNumber(value.lineHeight, 3);
    variables[`--text-${name}--letter-spacing`] = `${formatNumber(value.tracking, 4)}em`;
  }
  return variables;
}

function shapeVariables({ shape }: Appearance): CssVariables {
  return {
    "--radius-xs": px(shape.radiusXs),
    "--radius-sm": px(shape.radiusSm),
    "--radius-button": shape.button === "pill" ? px(PILL_RADIUS_PX) : px(shape.radiusXs),
    "--radius-field": px(shape.radiusXs),
    "--field-fill": shape.field === "filled" ? "100%" : "0%",
    "--field-edge": shape.field === "filled" ? "0%" : "100%",
  };
}

function spaceVariables({ space }: Appearance): CssVariables {
  return {
    "--spacing-margin": fluidClamp(space.margin.min, space.margin.max),
    "--spacing-gutter": fluidClamp(space.gutter.min, space.gutter.max),
    "--spacing-section": fluidClamp(space.section.min, space.section.max),
    "--spacing-section-sm": fluidClamp(space.sectionSm.min, space.sectionSm.max),
    "--spacing-header": `${formatNumber(space.header)}rem`,
    "--container-page": `${formatNumber(space.page)}rem`,
  };
}

function motionVariables({ motion }: Appearance): CssVariables {
  const variables: CssVariables = {};
  for (const token of DURATION_TOKENS) variables[DURATION_VARIABLES[token]] = `${motion.durations[token]}ms`;
  for (const token of EASING_TOKENS) variables[EASING_VARIABLES[token]] = cubicBezier(motion.easings[token]);
  variables["--default-transition-duration"] = `${motion.durations.base}ms`;
  variables["--default-transition-timing-function"] = cubicBezier(motion.easings.standard);
  return variables;
}

function stageVariables({ stage }: Appearance): CssVariables {
  return { "--stage-shadow": formatNumber(stage.shadow, 2), "--stage-exposure": formatNumber(stage.exposure, 2) };
}

/** Every token of the appearance as a custom property. */
export function appearanceVariables(appearance: Appearance): CssVariables {
  return {
    ...colorVariables(appearance),
    ...typeVariables(appearance),
    ...shapeVariables(appearance),
    ...spaceVariables(appearance),
    ...motionVariables(appearance),
    ...stageVariables(appearance),
  };
}

/**
 * The store's scope: the document root unless the admin is showing. The admin keeps the shipped
 * design (see src/components/admin/shell/admin-area.tsx), so a store theme never changes its tools.
 */
export const STORE_SCOPE_SELECTOR = ':root:not([data-area="admin"])';

/** `selector{--a:b;…}`: the stylesheet the root layout prints in <head>. */
export function appearanceStylesheet(appearance: Appearance, selector: string = STORE_SCOPE_SELECTOR): string {
  const declarations = Object.entries(appearanceVariables(appearance))
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
  return `${selector}{${declarations}}`;
}

/** Attributes for <html>: the template, the mode and the motion switch, for CSS and scripts. */
export function appearanceAttributes(appearance: Appearance): Record<string, string | undefined> {
  return {
    "data-theme": appearance.template,
    "data-mode": appearance.mode,
    "data-motion": appearance.motion.reduceEffects ? "reduced" : undefined,
  };
}
