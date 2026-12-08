/**
 * Rounded-rectangle outlines: the cross-section of routed and moulded boxes (speaker cabinets,
 * radio cases, soundbar bodies). Unlike a superellipse, a rounded rectangle keeps its sides flat
 * and its corner radius constant, which is how a cabinet maker rounds the edge of a box.
 *
 * Every outline is sampled with the same topology (a fixed number of points per corner, none on
 * the flat sides), so rings of different sizes, insets and radii line up vertex for vertex in a
 * loft. Sampling starts at the middle of the bottom side and runs counter-clockwise, which puts
 * the seam of wrapped textures (wood grain, fabric) underneath, where nobody looks.
 */
export interface RectOutline {
  /** Half extent along x, metres. */
  halfWidth: number;
  /** Half extent along y, metres. */
  halfHeight: number;
  /** Corner radius, metres (kept between MIN_CORNER_RADIUS and the smaller half extent). */
  radius: number;
}

export const DEFAULT_CORNER_STEPS = 12;
/** Corners never get sharper than this, so every offset ring keeps a defined normal. */
export const MIN_CORNER_RADIUS = 0.0004;

export interface SampledOutline {
  /** Number of samples; the last one repeats the first. */
  count: number;
  x: Float64Array;
  y: Float64Array;
  /** Outward unit normal in the outline plane. */
  nx: Float64Array;
  ny: Float64Array;
  /** Cumulative arc length, metres. */
  s: Float64Array;
}

const QUARTER_TURN = Math.PI / 2;
/** Corner centres (sign of x, sign of y) and start angles, counter-clockwise from bottom-right. */
const CORNERS: ReadonlyArray<readonly [number, number, number]> = [
  [1, -1, -QUARTER_TURN],
  [1, 1, 0],
  [-1, 1, QUARTER_TURN],
  [-1, -1, Math.PI],
];

/** Corner radius actually drawn; outlines smaller than the minimum radius (cap centres) shrink to a point. */
export function clampRadius(outline: RectOutline): number {
  const limit = Math.max(Math.min(outline.halfWidth, outline.halfHeight), 0);
  return Math.min(Math.max(outline.radius, MIN_CORNER_RADIUS), limit);
}

/** Points in one sampled outline for a corner resolution. */
export function outlineSampleCount(cornerSteps: number): number {
  return CORNERS.length * (cornerSteps + 1) + 2;
}

export function sampleRectOutline(outline: RectOutline, cornerSteps = DEFAULT_CORNER_STEPS): SampledOutline {
  const count = outlineSampleCount(cornerSteps);
  const result: SampledOutline = {
    count,
    x: new Float64Array(count),
    y: new Float64Array(count),
    nx: new Float64Array(count),
    ny: new Float64Array(count),
    s: new Float64Array(count),
  };
  const radius = clampRadius(outline);
  const innerX = Math.max(outline.halfWidth - radius, 0);
  const innerY = Math.max(outline.halfHeight - radius, 0);
  let index = 0;
  const push = (x: number, y: number, nx: number, ny: number) => {
    result.x[index] = x;
    result.y[index] = y;
    result.nx[index] = nx;
    result.ny[index] = ny;
    if (index > 0) result.s[index] = result.s[index - 1] + Math.hypot(x - result.x[index - 1], y - result.y[index - 1]);
    index += 1;
  };
  push(0, -outline.halfHeight, 0, -1);
  for (const [signX, signY, start] of CORNERS) {
    for (let step = 0; step <= cornerSteps; step += 1) {
      const angle = start + (step / cornerSteps) * QUARTER_TURN;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      push(signX * innerX + radius * cos, signY * innerY + radius * sin, cos, sin);
    }
  }
  push(0, -outline.halfHeight, 0, -1);
  return result;
}

/** The outline moved inwards by `inset` on every side (corners keep at least MIN_CORNER_RADIUS). */
export function insetOutline(outline: RectOutline, inset: number): RectOutline {
  return {
    halfWidth: Math.max(outline.halfWidth - inset, 0),
    halfHeight: Math.max(outline.halfHeight - inset, 0),
    radius: Math.max(outline.radius - inset, MIN_CORNER_RADIUS),
  };
}

/** The outline scaled about its centre (used to close flat caps). */
export function scaleOutline(outline: RectOutline, scale: number): RectOutline {
  return { halfWidth: outline.halfWidth * scale, halfHeight: outline.halfHeight * scale, radius: outline.radius * scale };
}
