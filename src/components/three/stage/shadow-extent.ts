/**
 * The studio's contact shadow as geometry: how soft each layer is, how far the shadow reaches past
 * the footprint of the product, and the outline it covers on the ground. The shadow renderer
 * (contact-shadows.tsx) and the framing (camera-fit.ts) share these numbers, so every framed view
 * keeps the whole shadow inside the picture and the shadow always fades out before its plane ends.
 * Free of React; only plain arithmetic on world-space points.
 */

export interface ShadowLayer {
  /** Height above the ground that still casts shadow, metres. */
  far: number;
  /** Softness, in the units it was tuned in: blur taps of a 256 px map that spans four shadow scales. */
  blur: number;
  opacity: number;
}

/** Two layers read like studio photography: a tight, dark core and a wide, faint penumbra. */
export const STUDIO_SHADOW_LAYERS: readonly ShadowLayer[] = [
  { far: 0.035, blur: 1.4, opacity: 0.75 },
  { far: 0.22, blur: 5.5, opacity: 0.42 },
];

/**
 * The blur grows with the product (radius of the stage, metres), so a pair of earbuds and a pair of
 * headphones photograph with the same soft shadow, within these bounds. Past the height that still
 * casts shadow (the penumbra's `far`) it stops growing, as the penumbra under a softbox does: it
 * depends on how high the body rises, not on how wide the product is.
 */
const MIN_SHADOW_SCALE = 0.05;
const MAX_SHADOW_SCALE = 0.22;

export function shadowScale(radius: number): number {
  return Math.min(Math.max(radius, MIN_SHADOW_SCALE), MAX_SHADOW_SCALE);
}

/** World length of one blur tap of a layer, metres (the first blur pass; the second takes 0.4 of it). */
export function shadowBlurStep(layer: ShadowLayer, radius: number): number {
  return (layer.blur * 4 * shadowScale(radius)) / 256;
}

/**
 * Blurred shadow below this share of full darkness fades to nothing (smoothly, over the next share
 * as much again). That is the last stretch of the blur's tail, at most 3.5/255 of alpha after the
 * layer's opacity: invisible on the page, but without it the shadow would only end where the
 * blur kernel does, far out, wherever the picture or the plane happened to cut it.
 */
export const SHADOW_TAIL_CUTOFF = 0.03;

/**
 * How far past the footprint the shadow reaches, in blur steps of the softest layer. Measured on the
 * two-pass blur kernel (nine taps, then nine at 0.4 of the step) for a straight edge of full
 * darkness, in any direction: past VISIBLE_TAIL_STEPS no layer shows a single level of alpha,
 * past ZERO_TAIL_STEPS (with room for texture filtering) the cut-off shadow is exactly zero.
 */
const VISIBLE_TAIL_STEPS = 4.15;
const ZERO_TAIL_STEPS = 4.5;

function softestStep(radius: number, layers: readonly ShadowLayer[]): number {
  let step = 0;
  for (const layer of layers) step = Math.max(step, shadowBlurStep(layer, radius));
  return step;
}

/** Distance past the footprint beyond which the shadow is exactly zero, metres (sizes the planes). */
export function shadowReach(radius: number, layers: readonly ShadowLayer[] = STUDIO_SHADOW_LAYERS): number {
  return softestStep(radius, layers) * ZERO_TAIL_STEPS;
}

/** Distance past the footprint where the shadow stops showing, metres (the outline the framing keeps in frame). */
export function visibleShadowReach(radius: number, layers: readonly ShadowLayer[] = STUDIO_SHADOW_LAYERS): number {
  return softestStep(radius, layers) * VISIBLE_TAIL_STEPS;
}

/** Highest point that still casts shadow, metres. */
export function shadowHeight(layers: readonly ShadowLayer[] = STUDIO_SHADOW_LAYERS): number {
  let height = 0;
  for (const layer of layers) height = Math.max(height, layer.far);
  return height;
}

/** Corners of the polygon drawn around each footprint point, on the circle of the visible reach. */
const OUTLINE_SIDES = 24;

/**
 * Drops the points that cannot be on the convex hull: those strictly inside the polygon of the
 * extreme points in eight directions (Akl-Toussaint). A model's footprint is tens of thousands of
 * points; a few hundred remain.
 */
function hullCandidates(coordinates: number[]): number[] {
  const count = coordinates.length / 2;
  if (count < 16) return coordinates;
  const corners: number[] = [];
  for (let side = 0; side < 8; side += 1) {
    const dx = Math.cos((side * Math.PI) / 4);
    const dz = Math.sin((side * Math.PI) / 4);
    let best = 0;
    let bestDot = -Infinity;
    for (let index = 0; index < count; index += 1) {
      const dot = coordinates[index * 2] * dx + coordinates[index * 2 + 1] * dz;
      if (dot > bestDot) {
        bestDot = dot;
        best = index;
      }
    }
    if (corners[corners.length - 1] !== best && corners[0] !== best) corners.push(best);
  }
  if (corners.length < 3) return coordinates;
  const kept: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const x = coordinates[index * 2];
    const z = coordinates[index * 2 + 1];
    let isInside = true;
    for (let corner = 0; corner < corners.length && isInside; corner += 1) {
      const a = corners[corner];
      const b = corners[(corner + 1) % corners.length];
      const ax = coordinates[a * 2];
      const az = coordinates[a * 2 + 1];
      isInside = (coordinates[b * 2] - ax) * (z - az) - (coordinates[b * 2 + 1] - az) * (x - ax) > 0;
    }
    if (!isInside) kept.push(x, z);
  }
  return kept;
}

/** Convex hull (counter-clockwise) of 2D points given as [x0, z0, x1, z1, ...]. */
function convexHull(coordinates: number[]): number[] {
  const count = coordinates.length / 2;
  const order = Array.from({ length: count }, (_, index) => index);
  order.sort((a, b) => coordinates[a * 2] - coordinates[b * 2] || coordinates[a * 2 + 1] - coordinates[b * 2 + 1]);
  const cross = (o: number, a: number, b: number) =>
    (coordinates[a * 2] - coordinates[o * 2]) * (coordinates[b * 2 + 1] - coordinates[o * 2 + 1]) -
    (coordinates[a * 2 + 1] - coordinates[o * 2 + 1]) * (coordinates[b * 2] - coordinates[o * 2]);
  const lower: number[] = [];
  for (const index of order) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], index) <= 0) lower.pop();
    lower.push(index);
  }
  const upper: number[] = [];
  for (let position = order.length - 1; position >= 0; position -= 1) {
    const index = order[position];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], index) <= 0) upper.pop();
    upper.push(index);
  }
  const hull = count < 3 ? order : [...lower.slice(0, -1), ...upper.slice(0, -1)];
  return hull.flatMap((index) => [coordinates[index * 2], coordinates[index * 2 + 1]]);
}

/**
 * Outline of the contact shadow on the ground (y = 0) for a sample of the model's world-space
 * points, as [x, 0, z, ...] points: the footprint of everything low enough to cast shadow, grown
 * by the shadow's visible reach. Nothing of the shadow shows outside it (a product's rounded or
 * raised edges keep it well inside), so a frame that holds the outline holds the whole shadow.
 * Empty when nothing is low enough to cast one.
 */
export function shadowOutline(points: Float32Array, radius: number, layers: readonly ShadowLayer[] = STUDIO_SHADOW_LAYERS): Float32Array {
  const ceiling = shadowHeight(layers);
  const footprint: number[] = [];
  for (let index = 0; index < points.length; index += 3) {
    if (points[index + 1] <= ceiling) footprint.push(points[index], points[index + 2]);
  }
  if (footprint.length === 0) return new Float32Array(0);
  const hull = convexHull(hullCandidates(footprint));
  const reach = visibleShadowReach(radius, layers);
  const grown: number[] = [];
  for (let index = 0; index < hull.length; index += 2) {
    for (let side = 0; side < OUTLINE_SIDES; side += 1) {
      const angle = (side / OUTLINE_SIDES) * Math.PI * 2;
      grown.push(hull[index] + Math.cos(angle) * reach, hull[index + 1] + Math.sin(angle) * reach);
    }
  }
  const outline = convexHull(grown);
  const result = new Float32Array((outline.length / 2) * 3);
  for (let index = 0; index < outline.length / 2; index += 1) {
    result[index * 3] = outline[index * 2];
    result[index * 3 + 2] = outline[index * 2 + 1];
  }
  return result;
}
