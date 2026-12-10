/**
 * Fluid sizes: a value that grows with the screen from the 390 px design width to the 1440 px one
 * and stays put outside them, written as the `clamp()` the store's tokens always used
 * (`--text-body: clamp(1rem, 0.9768rem + 0.095vw, 1.0625rem)`). Also the type-scale generator of the
 * editor: a base size and a ratio per screen width give every step.
 */
import type { TypeStep, TypeStepValue } from "./schema";

const ROOT_FONT_SIZE_PX = 16;
export const FLUID_FROM_PX = 390;
export const FLUID_TO_PX = 1440;

const DECIMALS = 4;

/** 0.97680000 → "0.9768"; -0 → "0". */
export function formatNumber(value: number, decimals = DECIMALS): string {
  const rounded = Number(value.toFixed(decimals));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

/** `clamp(min, intercept + slope·vw, max)` in rem, or a plain rem value when both ends are equal. */
export function fluidClamp(minRem: number, maxRem: number): string {
  if (minRem === maxRem) return `${formatNumber(minRem)}rem`;
  const fromRem = FLUID_FROM_PX / ROOT_FONT_SIZE_PX;
  const toRem = FLUID_TO_PX / ROOT_FONT_SIZE_PX;
  const slope = (maxRem - minRem) / (toRem - fromRem);
  const interceptRem = minRem - slope * fromRem;
  const low = Math.min(minRem, maxRem);
  const high = Math.max(minRem, maxRem);
  return `clamp(${formatNumber(low)}rem, ${formatNumber(interceptRem)}rem + ${formatNumber(slope * 100, 3)}vw, ${formatNumber(high)}rem)`;
}

/** Steps of the scale relative to the body text: the exponent of the ratio each one uses. */
const STEP_EXPONENTS: Record<TypeStep, number> = {
  label: -2,
  caption: -1.5,
  small: -1,
  body: 0,
  lead: 1,
  titleSm: 2,
  title: 3,
  headline: 4.5,
  display: 5.6,
  displayXl: 6.6,
};

/** Steps that never shrink below this on a phone: captions and labels must stay legible. */
const SMALLEST_TEXT_REM = 0.75;

export interface ScaleInput {
  /** Body text on a 1440 px screen, rem. */
  baseRem: number;
  /** Ratio between neighbouring steps on a 1440 px screen. */
  ratio: number;
  /** Ratio on a 390 px screen: smaller, so headlines fit a phone. */
  mobileRatio: number;
}

/**
 * Every step's sizes from a modular scale. The phone body is 1rem at most (never smaller than the
 * browser's default reading size); line heights and tracking stay as they are in `current`.
 */
export function generateTypeScale(input: ScaleInput, current: Record<TypeStep, TypeStepValue>): Record<TypeStep, TypeStepValue> {
  const mobileBase = Math.min(input.baseRem, 1);
  const entries = (Object.keys(STEP_EXPONENTS) as TypeStep[]).map((step) => {
    const exponent = STEP_EXPONENTS[step];
    const max = Math.max(input.baseRem * input.ratio ** exponent, SMALLEST_TEXT_REM);
    const min = Math.max(Math.min(mobileBase * input.mobileRatio ** exponent, max), SMALLEST_TEXT_REM);
    return [step, { ...current[step], min: roundRem(min), max: roundRem(max) }] as const;
  });
  return Object.fromEntries(entries) as Record<TypeStep, TypeStepValue>;
}

/** Sizes are kept to 1/1000 rem: enough for any screen, short in the JSON. */
function roundRem(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Multiply every step by `factor` (the Basics "text size"). */
export function scaleTypeSteps(steps: Record<TypeStep, TypeStepValue>, factor: number): Record<TypeStep, TypeStepValue> {
  const entries = (Object.entries(steps) as Array<[TypeStep, TypeStepValue]>).map(([step, value]) => [
    step,
    { ...value, min: roundRem(Math.max(value.min * factor, SMALLEST_TEXT_REM)), max: roundRem(Math.max(value.max * factor, SMALLEST_TEXT_REM)) },
  ]);
  return Object.fromEntries(entries) as Record<TypeStep, TypeStepValue>;
}
