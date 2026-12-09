import type { BufferGeometry } from "three";

import { addTangents } from "./tangents";

/**
 * UV fixes for grained and brushed finishes on lofted parts (plinths, cabinets).
 *
 * The shared walnut texture runs its grain along v. It repeats seamlessly across the grain (u)
 * but not along it, and its figure wanders within a hand's width: right for a small part, busy
 * and seamed across a cabinet side. `grainScaleToFit` and `scaleGrain` therefore stretch the grain
 * along its length until the part spans a single tile, the way a long veneer or plank shows long,
 * nearly straight grain.
 */

/**
 * "around" UVs measure v round each ring's own outline, so on a round-over the smaller rings lag
 * behind the full one and the texture shears across the corners, which breaks a brushed highlight
 * or a grain line into steps there. Every ring takes the v of the widest ring instead, square to
 * the profile. `rows` is the number of rings of the loft.
 */
export function squareAroundUvs(geometry: BufferGeometry, rows: number): BufferGeometry {
  const uv = geometry.getAttribute("uv");
  const columns = uv.count / rows;
  const last = columns - 1;
  let widest = 0;
  for (let row = 1; row < rows; row += 1) if (uv.getY(row * columns + last) > uv.getY(widest * columns + last)) widest = row;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) uv.setY(row * columns + column, uv.getY(widest * columns + column));
  }
  uv.needsUpdate = true;
  return addTangents(geometry);
}

function vRange(geometry: BufferGeometry): { low: number; span: number } {
  const uv = geometry.getAttribute("uv");
  let low = Infinity;
  let high = -Infinity;
  for (let index = 0; index < uv.count; index += 1) {
    low = Math.min(low, uv.getY(index));
    high = Math.max(high, uv.getY(index));
  }
  return { low, span: Math.max(high - low, Number.EPSILON) };
}

/**
 * Scale along the grain that makes `geometry` span at most `share` of one texture tile (1 when it
 * already fits). Parts of one object share the scale of the longest part, so their grain matches.
 */
export function grainScaleToFit(geometry: BufferGeometry, tileMetres: number, share = 0.98): number {
  return Math.min(1, (tileMetres * share) / vRange(geometry).span);
}

/** Shifts v to start at 0 and scales it by `scale`; a uniform scale of one axis keeps the tangents. */
export function scaleGrain(geometry: BufferGeometry, scale: number): BufferGeometry {
  const uv = geometry.getAttribute("uv");
  const { low } = vRange(geometry);
  for (let index = 0; index < uv.count; index += 1) uv.setY(index, (uv.getY(index) - low) * scale);
  uv.needsUpdate = true;
  return geometry;
}
