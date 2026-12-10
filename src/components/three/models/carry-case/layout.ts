import type { FamilyParams } from "@/lib/three/model-descriptor";

import { outlinePointAt, type SuperellipseShape } from "../../geometry/superellipse";
import { plausibleDimensions } from "../dimensions";
import type { ModelDimensions } from "../types";

/**
 * Hard case layout, in metres. The catalog gives the outside size as width × depth × height with
 * the case lying flat ("215 × 190 × 85 mm"): a moulded clamshell, the zip running round it at the
 * parting line and a fabric hinge at the back where the zip ends.
 *
 * Axes: +Y up, +X to the right, +Z to the front. The case lies on y = 0, centred on the origin.
 * Positions round the outline use a "front-based" angle φ: 0 = right side (+X), 90° = front (+Z),
 * 180° = left side, 270° = back.
 */
export type CarryCaseParams = FamilyParams["carry-case"];
export type CaseShape = CarryCaseParams["shape"];

export const CARRY_CASE_DEFAULT_DIMENSIONS: Record<CaseShape, ModelDimensions> = {
  oval: [0.215, 0.19, 0.085],
  box: [0.24, 0.2, 0.09],
};

interface ShapeProfile {
  /** Exponent of the outline seen from above (2 = ellipse, higher = boxier). */
  outline: number;
  /** Round-over where the bottom and the top meet the side wall. */
  bottomRadius: number;
  topRadius: number;
  /** How far the lid's top bulges up in the middle. */
  dome: number;
}

/** The oval case is a soft pillow of a shell; the box keeps flatter faces and tighter edges. */
const PROFILES: Record<CaseShape, ShapeProfile> = {
  oval: { outline: 2.5, bottomRadius: 0.024, topRadius: 0.027, dome: 0.006 },
  box: { outline: 4.6, bottomRadius: 0.013, topRadius: 0.015, dome: 0.0025 },
};

const DEG = Math.PI / 180;
/** Zip construction: visible tape band between the shells, the rolled shell edges, the hinge. */
const ZIP = {
  /** Parting line height as a share of the case height (the base is a little deeper than the lid). */
  split: 0.47,
  gap: 0.0085,
  lip: 0.0024,
  /** Tape surface inside the shell outline, as a share of the lip radius. */
  tapeShare: 0.8,
  /** Half of the zip-free arc at the back, where a fabric hinge joins lid and base. */
  hingeHalf: 34 * DEG,
  /** The two sliders meet here (front right, where the camera finds them). */
  sliderAngle: 38 * DEG,
  /** The carry loop hangs from the seam on the right side, a little behind the middle. */
  loopAngle: -14 * DEG,
} as const;

export interface CarryCaseLayout {
  params: CarryCaseParams;
  width: number;
  depth: number;
  height: number;
  /** Outline at the parting line (a along X, b along Z). */
  outline: SuperellipseShape;
  bottomRadius: number;
  topRadius: number;
  dome: number;
  splitY: number;
  /** Top of the base shell's rolled edge and bottom of the lid's. */
  baseTop: number;
  lidBottom: number;
  lip: number;
  tapeInset: number;
  /** The zip's teeth run from `zipFrom` to `zipTo` (front-based radians, counter-clockwise seen from above). */
  zipFrom: number;
  zipTo: number;
  sliderAngle: number;
  loopAngle: number;
}

export function computeCarryCaseLayout(params: CarryCaseParams, dimensions?: ModelDimensions | null): CarryCaseLayout {
  const [width, depth, height] = plausibleDimensions(dimensions, CARRY_CASE_DEFAULT_DIMENSIONS[params.shape]);
  const profile = PROFILES[params.shape];
  const splitY = height * ZIP.split;
  return {
    params,
    width,
    depth,
    height,
    outline: { a: width / 2, b: depth / 2, n: profile.outline },
    bottomRadius: Math.min(profile.bottomRadius, splitY - ZIP.gap / 2 - ZIP.lip),
    topRadius: Math.min(profile.topRadius, height - splitY - ZIP.gap / 2 - ZIP.lip - profile.dome),
    dome: profile.dome,
    splitY,
    baseTop: splitY - ZIP.gap / 2,
    lidBottom: splitY + ZIP.gap / 2,
    lip: ZIP.lip,
    tapeInset: ZIP.lip * ZIP.tapeShare,
    zipFrom: -Math.PI / 2 + ZIP.hingeHalf,
    zipTo: (3 * Math.PI) / 2 - ZIP.hingeHalf,
    sliderAngle: ZIP.sliderAngle,
    loopAngle: ZIP.loopAngle,
  };
}

export function carryCaseLayoutKey(layout: CarryCaseLayout): string {
  return [layout.params.shape, layout.width, layout.depth, layout.height].map(String).join(":");
}

/**
 * Point on the outline at front-based angle φ, pushed outwards by `offset` (negative = inside),
 * with the outward normal; world x, z.
 */
export function outlineAt(layout: CarryCaseLayout, phi: number, offset: number) {
  // The outline's own parameter runs from +X towards −Z; the front-based angle runs towards +Z.
  const [x, y] = outlinePointAt(layout.outline, -phi, offset);
  const [xOut, yOut] = outlinePointAt(layout.outline, -phi, offset + 1e-4);
  const nx = xOut - x;
  const nz = -(yOut - y);
  const length = Math.hypot(nx, nz) || 1;
  return { x, z: -y, nx: nx / length, nz: nz / length };
}
