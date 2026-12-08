import type { FamilyParams } from "@/lib/three/model-descriptor";

import type { SuperellipseShape } from "../../geometry/superellipse";
import { plausibleDimensions } from "../dimensions";
import type { ModelDimensions } from "../types";

/**
 * Over-ear headphone layout: every part size and position, derived from the family params and
 * the product's real dimensions (height × width × depth, metres).
 *
 * Axes: +Y up, +X towards the right ear cup, +Z towards the front. The cups stand on the ground
 * (y = 0). Each cup is modelled in its own frame: local x = front/back, local y = up, local z =
 * the cup axis pointing away from the head (cushion face at z = 0).
 */
export type OverEarParams = FamilyParams["over-ear"];

/** Typical size when the catalog gives none: 190 × 165 × 82 mm. */
export const OVER_EAR_DEFAULT_DIMENSIONS: ModelDimensions = [0.19, 0.165, 0.082];

/** Proportions taken from measured reference headphones; all relative to the cup half-width `a`. */
const CUP_RATIO = { round: 1, oval: 1.3, squircle: 1.1 } as const;
const CUP_EXPONENT = { round: 2, oval: 2.15, squircle: 3.6 } as const;
const PROPORTIONS = {
  cushionThickness: 0.62,
  cushionWidth: 0.43,
  housingThickness: 0.56,
  driverRadius: 0.64,
  explodeStep: 0.78,
} as const;
const LIMITS = {
  cushionMin: 0.017,
  cushionMax: 0.026,
  trim: 0.0022,
  capClosed: 0.006,
  capDome: 0.0035,
  grilleRim: 0.0052,
  yokeGap: 0.0032,
  forkWidth: 0.0058,
  ringWidth: 0.0044,
  yokeThickness: 0.0046,
  stemHinge: 0.011,
  stemDepthShare: 0.96,
  sliderLength: 0.015,
  stemLength: 0.018,
  minGapShare: 0.62,
  bandArcExponent: 2.35,
} as const;

const BAND_SIZES = {
  single: { thickness: 0.0068, width: 0.03, padWidth: 0.027, padThickness: 0.011 },
  split: { thickness: 0.0042, width: 0.024, padWidth: 0.034, padThickness: 0.0095 },
  suspension: { thickness: 0.0044, width: 0.027, padWidth: 0.036, padThickness: 0.0042 },
} as const;

export interface OverEarLayout {
  params: OverEarParams;
  cup: SuperellipseShape;
  cushionThickness: number;
  cushionWidth: number;
  trimThickness: number;
  housingThickness: number;
  /** Closed back: domed outer shell. Open back: rim ring around the grille. */
  capThickness: number;
  capDome: number;
  cupCenterY: number;
  /** |x| of the cushion face. */
  innerX: number;
  /** Local z (cup axis) of the yoke pivots: the middle of the housing. */
  pivotZ: number;
  yokeGap: number;
  yokeWidth: number;
  yokeThickness: number;
  yokeTopY: number;
  bandEndY: number;
  bandTopY: number;
  bandThickness: number;
  bandWidth: number;
  padWidth: number;
  padThickness: number;
  driverRadius: number;
  explodeStep: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function computeOverEarLayout(params: OverEarParams, dimensions?: ModelDimensions | null): OverEarLayout {
  const [height, width, depth] = plausibleDimensions(dimensions, OVER_EAR_DEFAULT_DIMENSIONS);
  const isStem = params.yoke === "stem";
  const yokeWidth = params.yoke === "ring" ? LIMITS.ringWidth : LIMITS.forkWidth;
  const cupDepth = isStem ? depth * LIMITS.stemDepthShare : depth - 2 * (LIMITS.yokeGap + yokeWidth);
  const a = cupDepth / 2;
  const cup: SuperellipseShape = { a, b: a * CUP_RATIO[params.cupShape], n: CUP_EXPONENT[params.cupShape] };

  const cushionThickness = clamp(a * PROPORTIONS.cushionThickness, LIMITS.cushionMin, LIMITS.cushionMax);
  const housingThickness = a * PROPORTIONS.housingThickness;
  const isOpen = params.back === "open";
  const capThickness = isOpen ? LIMITS.grilleRim : LIMITS.capClosed;
  const capDome = isOpen ? 0 : LIMITS.capDome;
  const outward = cushionThickness + LIMITS.trim + housingThickness + capThickness + capDome;
  const innerX = Math.max(width / 2 - outward, cup.b * LIMITS.minGapShare);

  const cupCenterY = cup.b;
  const yokeTopY = isStem ? cupCenterY + cup.b + LIMITS.stemHinge : cupCenterY + cup.b + LIMITS.yokeGap + yokeWidth;
  const bandEndY = yokeTopY + (isStem ? LIMITS.stemLength : LIMITS.sliderLength);
  const band = BAND_SIZES[params.band];

  return {
    params,
    cup,
    cushionThickness,
    cushionWidth: Math.min(cup.a, cup.b) * PROPORTIONS.cushionWidth,
    trimThickness: LIMITS.trim,
    housingThickness,
    capThickness,
    capDome,
    cupCenterY,
    innerX,
    pivotZ: cushionThickness + LIMITS.trim + housingThickness / 2,
    yokeGap: LIMITS.yokeGap,
    yokeWidth,
    yokeThickness: LIMITS.yokeThickness,
    yokeTopY,
    bandEndY,
    bandTopY: Math.max(height, bandEndY + cup.b),
    bandThickness: band.thickness,
    bandWidth: band.width,
    padWidth: band.padWidth,
    padThickness: band.padThickness,
    driverRadius: Math.min(cup.a, cup.b) * PROPORTIONS.driverRadius,
    explodeStep: a * PROPORTIONS.explodeStep,
  };
}

/** Half-span (x) and height of the headband arc's centre line. */
export function bandArc(layout: OverEarLayout) {
  return {
    halfSpan: layout.innerX + layout.pivotZ,
    baseY: layout.bandEndY,
    rise: layout.bandTopY - layout.bandThickness / 2 - layout.bandEndY,
    exponent: LIMITS.bandArcExponent,
  };
}

/** Stable identity of a layout, for memoising geometry. */
export function layoutKey(layout: OverEarLayout): string {
  return JSON.stringify(layout);
}
