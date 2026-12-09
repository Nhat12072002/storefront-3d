import type { FamilyParams } from "@/lib/three/model-descriptor";

import { insetOutline, type RectOutline } from "../../geometry/rect-outline";
import { plausibleDimensions } from "../dimensions";
import type { ModelDimensions } from "../types";

/**
 * Soundbar layout, in metres. The catalog gives width × height × depth, but its first triple is
 * the compact size, so the length always comes from `params.length` and only the height and depth
 * are read from the dimensions.
 *
 * Axes: +X along the bar (to the right), +Y up, +Z towards the listener. Cross-sections are drawn
 * in "section" coordinates: section x = world z (front positive), section y = world y measured
 * from the centre of the bar. The bar stands on two rubber strips at y = 0.
 */
export type SoundbarParams = FamilyParams["soundbar"];

export const SOUNDBAR_LENGTH: Record<SoundbarParams["length"], number> = { compact: 0.8, full: 1.2 };
/** Typical height and depth (65 × 95 mm) when the catalog gives none. */
const DEFAULT_HEIGHT = 0.065;
const DEFAULT_DEPTH = 0.095;

/** Proportions from measured slim soundbars: thick milled end caps, a soft radius on the long edges. */
const SECTION = {
  footHeight: 0.0025,
  /** Corner radius of the end caps' outline (the bar's silhouette). */
  capRadius: 0.013,
  capThickness: 0.012,
  /** How far the end caps stand proud of the body all round. */
  capProud: 0.0022,
  capRoundOver: 0.0045,
  capInnerRound: 0.0007,
} as const;

/** The cloth (or metal grille) wrapped round the front: how thick, and where it ends top and bottom. */
const WRAP = {
  fabric: { offset: 0.0014, roll: 0.0013, tuck: 0.003, endTuck: 0.0045 },
  grille: { offset: 0.0009, roll: 0.0007, tuck: 0.002, endTuck: 0 },
  /** Flat run of the wrap past the front corners, on the top and on the underside. */
  topReach: 0.012,
  bottomReach: 0.006,
} as const;

export interface SoundbarLayout {
  params: SoundbarParams;
  length: number;
  height: number;
  depth: number;
  footHeight: number;
  /** Height of the bar's centre above the ground. */
  centerY: number;
  /** Silhouette of the end caps and the body inside them (section coordinates). */
  capOutline: RectOutline;
  bodyOutline: RectOutline;
  capThickness: number;
  capRoundOver: number;
  capInnerRound: number;
  /** |x| of the end caps' inner faces. */
  capInnerX: number;
  wrap: { offset: number; roll: number; tuck: number; endTuck: number; topSeam: number; bottomSeam: number };
}

export function computeSoundbarLayout(params: SoundbarParams, dimensions?: ModelDimensions | null): SoundbarLayout {
  const length = SOUNDBAR_LENGTH[params.length];
  const [, height, depth] = plausibleDimensions(dimensions, [length, DEFAULT_HEIGHT, DEFAULT_DEPTH]);
  const sectionHeight = height - SECTION.footHeight;
  const capOutline: RectOutline = { halfWidth: depth / 2, halfHeight: sectionHeight / 2, radius: SECTION.capRadius };
  const bodyOutline = insetOutline(capOutline, SECTION.capProud);
  const corner = bodyOutline.halfWidth - bodyOutline.radius;
  const wrap = params.fabric ? WRAP.fabric : WRAP.grille;
  return {
    params,
    length,
    height,
    depth,
    footHeight: SECTION.footHeight,
    centerY: SECTION.footHeight + sectionHeight / 2,
    capOutline,
    bodyOutline,
    capThickness: SECTION.capThickness,
    capRoundOver: SECTION.capRoundOver,
    capInnerRound: SECTION.capInnerRound,
    capInnerX: length / 2 - SECTION.capThickness,
    wrap: { ...wrap, topSeam: corner - WRAP.topReach, bottomSeam: corner - WRAP.bottomReach },
  };
}

/** Stable identity of a layout, for memoising geometry. */
export function soundbarLayoutKey(layout: SoundbarLayout): string {
  return [layout.params.length, layout.params.fabric, layout.length, layout.height, layout.depth].map(String).join(":");
}
