import type { FamilyParams } from "@/lib/three/model-descriptor";

import { plausibleDimensions } from "../dimensions";
import type { ModelDimensions } from "../types";

/**
 * Proportions of the earbuds family, in metres. The catalog gives the charging case as
 * width × height × depth ("Case 58 × 48 × 24 mm"): the case stands upright on its base with the
 * lid hinged at the back. The buds have fixed real-world sizes per style.
 *
 * Axes: +Y up, +X to the right, +Z toward the camera (front of the case). The case stands on
 * y = 0 centred on the origin; buds are placed around it by `arrangement`.
 */
export type EarbudsParams = FamilyParams["earbuds"];
export type CaseShape = EarbudsParams["caseShape"];
export type BudStyle = EarbudsParams["style"];

export const CASE_DEFAULT_DIMENSIONS: Record<CaseShape, ModelDimensions> = {
  pebble: [0.058, 0.048, 0.024],
  square: [0.048, 0.048, 0.025],
  pill: [0.08, 0.04, 0.032],
};

interface CaseProfile {
  /** Top-view outline exponent (2 = elliptical ends, higher = boxier). */
  outline: number;
  /** Edge radius at the bottom and the top, as a share of half the depth. */
  bottomRadius: number;
  topRadius: number;
  /** Lid seam height as a share of the case height. */
  split: number;
  openDegrees: number;
}

const CASE_PROFILES: Record<CaseShape, CaseProfile> = {
  pebble: { outline: 2.5, bottomRadius: 0.78, topRadius: 0.95, split: 0.64, openDegrees: 104 },
  square: { outline: 3.6, bottomRadius: 0.5, topRadius: 0.62, split: 0.6, openDegrees: 100 },
  pill: { outline: 2.2, bottomRadius: 0.94, topRadius: 0.94, split: 0.56, openDegrees: 96 },
};

/** Wall of the case shells and depth of the recessed deck the buds sit in. */
const WALL = 0.0014;
const DECK_DEPTH = 0.0018;
const LID_CAVITY_SHARE = 0.72;

export interface CaseLayout {
  shape: CaseShape;
  width: number;
  height: number;
  depth: number;
  outline: number;
  bottomRadius: number;
  topRadius: number;
  splitY: number;
  openAngle: number;
  wall: number;
  deckY: number;
  lidCavity: number;
  /** Hinge axis (along X) position. */
  hingeY: number;
  hingeZ: number;
}

/**
 * A bud resting somewhere: position of its head centre and rotation in radians, applied in
 * "YXZ" order (roll about Z first, then tilt about X, then turn about Y). Beside the case the
 * y position is ignored: the bud is lowered until it rests on the ground.
 */
export interface BudPlacement {
  position: readonly [number, number, number];
  rotation: readonly [number, number, number];
}

export const BUD_ROTATION_ORDER = "YXZ";

export interface EarbudsLayout {
  params: EarbudsParams;
  case: CaseLayout;
  /** Centres of the two wells on the deck (x, z). */
  wells: readonly [readonly [number, number], readonly [number, number]];
  wellSize: readonly [number, number];
  /** Left bud seated in the case, or null when both buds lie beside it. */
  seated: BudPlacement | null;
  /** Buds lying on the ground in front of the case. */
  beside: ReadonlyArray<{ side: "left" | "right"; placement: BudPlacement }>;
}

function caseLayout(shape: CaseShape, size: ModelDimensions): CaseLayout {
  const profile = CASE_PROFILES[shape];
  const [width, height, depth] = size;
  const splitY = height * profile.split;
  return {
    shape,
    width,
    height,
    depth,
    outline: profile.outline,
    bottomRadius: (profile.bottomRadius * depth) / 2,
    topRadius: (profile.topRadius * depth) / 2,
    splitY,
    openAngle: (profile.openDegrees * Math.PI) / 180,
    wall: WALL,
    deckY: splitY - DECK_DEPTH,
    lidCavity: (height - splitY) * LID_CAVITY_SHARE,
    hingeY: splitY,
    hingeZ: -depth / 2 + 0.0026,
  };
}

/** Well footprint (x, z half sizes) per bud style. */
const WELL_SIZE: Record<BudStyle, readonly [number, number]> = {
  stem: [0.0052, 0.0044],
  bean: [0.0098, 0.0072],
  "sport-hook": [0.0105, 0.0078],
};

/** Height of the seated bud's head centre above the deck (beans sink in up to their touch surface). */
const SEATED_HEIGHT: Record<BudStyle, number> = { stem: 0.0058, bean: -0.0056, "sport-hook": 0 };

const QUARTER = Math.PI / 2;

function seatedPlacement(style: BudStyle, wellX: number, deckY: number): BudPlacement | null {
  if (style === "sport-hook") return null;
  // The left bud (mirrored: tip toward +X, touch surface toward -X). Stems stand upright in their
  // well; beans lie with the touch surface up and the tip down in the case.
  const rotation: readonly [number, number, number] = style === "stem" ? [0, 0.3, 0] : [0, 0.2, -QUARTER];
  return { position: [wellX, deckY + SEATED_HEIGHT[style], 0], rotation };
}

function besidePlacements(params: EarbudsParams, size: ModelDimensions): EarbudsLayout["beside"] {
  const [width, , depth] = size;
  const front = depth / 2 + 0.016;
  if (params.style === "sport-hook") {
    // Lying on the touch surface with the tip up; the hooks spread out flat beside the body.
    return [
      { side: "left", placement: { position: [-width * 0.28, 0, front + 0.004], rotation: [0, 0.5, QUARTER] } },
      { side: "right", placement: { position: [width * 0.3, 0, front], rotation: [0, -0.45, -QUARTER] } },
    ];
  }
  if (params.style === "bean") {
    return [{ side: "right", placement: { position: [width * 0.34, 0, front], rotation: [0, -0.6, -QUARTER] } }];
  }
  // A stem bud lies on its back, stem pointing to the right and a little toward the camera.
  return [{ side: "right", placement: { position: [width * 0.3, 0, front], rotation: [-QUARTER, QUARTER - 0.65, 0] } }];
}

export function computeEarbudsLayout(params: EarbudsParams, dimensions: ModelDimensions | null | undefined): EarbudsLayout {
  const size = plausibleDimensions(dimensions, CASE_DEFAULT_DIMENSIONS[params.caseShape]);
  const shell = caseLayout(params.caseShape, size);
  const wellX = size[0] * 0.23;
  const isOpen = params.caseOpen;
  return {
    params,
    case: shell,
    wells: [
      [-wellX, 0],
      [wellX, 0],
    ],
    wellSize: WELL_SIZE[params.style],
    seated: isOpen ? seatedPlacement(params.style, -wellX, shell.deckY) : null,
    beside: isOpen ? besidePlacements(params, size) : [],
  };
}

export function earbudsLayoutKey(layout: EarbudsLayout): string {
  const { params } = layout;
  const shell = layout.case;
  return [params.style, params.caseShape, params.caseOpen, shell.width, shell.height, shell.depth].map(String).join(":");
}
