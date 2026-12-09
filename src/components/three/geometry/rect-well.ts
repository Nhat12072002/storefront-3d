import type { BufferGeometry } from "three";

import { buildRectLoft, type RectRing } from "./rect-loft";
import { insetOutline, type RectOutline } from "./rect-outline";

/**
 * Rounded-rectangle openings cut into a face: meter windows, display wells, port slots. The face
 * gets a hole of `rectWellOpening(outline, lip)`; `buildRectWell` lines it with walls that roll
 * over a small lip and run straight back to the floor of the opening.
 */
const QUARTER_TURN = Math.PI / 2;
const LIP_STEPS = 4;

/** Outline of the hole an opening of `outline` needs in the face (the lip rounds into it). */
export function rectWellOpening(outline: RectOutline, lip: number): RectOutline {
  return { halfWidth: outline.halfWidth + lip, halfHeight: outline.halfHeight + lip, radius: outline.radius + lip };
}

/**
 * Walls of an opening cut into a face at z = 0, from a rounded lip down to z = −depth. Rings run
 * front to back, so the walls face into the opening.
 */
export function buildRectWell(outline: RectOutline, depth: number, lip: number): BufferGeometry {
  const rings: RectRing[] = [];
  for (let step = 0; step <= LIP_STEPS; step += 1) {
    const angle = (step / LIP_STEPS) * QUARTER_TURN;
    rings.push({ outline: insetOutline(rectWellOpening(outline, lip), lip * Math.sin(angle)), z: -lip * (1 - Math.cos(angle)) });
  }
  rings.push({ outline, z: -depth });
  return buildRectLoft(rings, { uv: "planar" });
}
