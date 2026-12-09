import type { FamilyParams } from "@/lib/three/model-descriptor";

import { plausibleDimensions } from "../dimensions";
import type { ModelDimensions } from "../types";

/**
 * Overall sizes of the portable speakers, in metres. The catalog gives width × height × depth
 * ("260 × 150 × 120 mm" for the Sotto Radio); round speakers are listed as "80 mm diameter × 180
 * mm" in words, which carries no triple, so they fall back to the measured product sizes below.
 * Round shapes read the width as their diameter.
 *
 * Axes: +Y up, +X to the right, +Z toward the camera. Every speaker stands on the ground (y = 0),
 * centred on the origin; the pill lies on its side with its long axis along X.
 */
export type PortableParams = FamilyParams["portable-speaker"];
export type PortableShape = PortableParams["shape"];

export const PORTABLE_DEFAULT_DIMENSIONS: Record<PortableShape, ModelDimensions> = {
  /** Calder Can: 80 mm diameter, 180 mm tall. */
  cylinder: [0.08, 0.18, 0.08],
  /** Capsule speaker lying down: 200 mm long, 70 mm across. */
  pill: [0.2, 0.07, 0.07],
  /** Calder Lantern: 140 mm diameter, 235 mm tall with the handle up. */
  lantern: [0.14, 0.235, 0.14],
  /** Sotto Radio. */
  brick: [0.26, 0.15, 0.12],
};

export interface PortableSize {
  width: number;
  height: number;
  depth: number;
}

export function portableSize(shape: PortableShape, dimensions?: ModelDimensions | null): PortableSize {
  const [width, height, depth] = plausibleDimensions(dimensions, PORTABLE_DEFAULT_DIMENSIONS[shape]);
  return { width, height, depth };
}

/** Stable identity of a speaker's geometry, for memoising it. */
export function portableKey(shape: PortableShape, strap: boolean, size: PortableSize): string {
  return [shape, strap, size.width, size.height, size.depth].map(String).join(":");
}
