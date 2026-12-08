/**
 * Superellipse outlines: |x/a|^n + |y/b|^n = 1.
 *
 * n = 2 is an ellipse (a circle when a = b); n ≈ 4 is the "squircle" of moulded products. Every
 * procedural shell in the library (ear cups, cushions, cases, buttons) is a stack of these rings,
 * so one sampler decides how smooth all silhouettes are.
 */

/** Dense samples used to measure arc length before resampling to the requested count. */
const DENSE_SAMPLES = 720;
const FULL_TURN = Math.PI * 2;

export interface SuperellipseShape {
  /** Half extent along x, in metres. */
  a: number;
  /** Half extent along y, in metres. */
  b: number;
  /** Exponent: 2 = ellipse, larger = boxier. */
  n: number;
}

function signedPower(value: number, exponent: number): number {
  return Math.sign(value) * Math.abs(value) ** exponent;
}

/** Point at polar parameter `theta` (radians, 0 = +x, counter-clockwise). */
export function superellipsePoint(shape: SuperellipseShape, theta: number): [number, number] {
  const exponent = 2 / shape.n;
  return [shape.a * signedPower(Math.cos(theta), exponent), shape.b * signedPower(Math.sin(theta), exponent)];
}

export interface SampledRing {
  /** x, y pairs; `count + 1` points, the last one repeats the first so UVs can wrap without a seam. */
  points: Float64Array;
  /** Cumulative arc length at each point (metres); the last entry is the perimeter. */
  lengths: Float64Array;
}

/**
 * Samples `count` points spaced evenly by arc length, starting at +x and turning counter-clockwise.
 * Even spacing keeps highlights smooth on boxy shapes, where angular sampling bunches up.
 */
export function sampleSuperellipse(shape: SuperellipseShape, count: number): SampledRing {
  const points = new Float64Array((count + 1) * 2);
  const lengths = new Float64Array(count + 1);
  if (shape.a <= 0 && shape.b <= 0) return { points, lengths };

  const dense = new Float64Array((DENSE_SAMPLES + 1) * 2);
  const denseLengths = new Float64Array(DENSE_SAMPLES + 1);
  for (let index = 0; index <= DENSE_SAMPLES; index += 1) {
    const [x, y] = superellipsePoint(shape, (index / DENSE_SAMPLES) * FULL_TURN);
    dense[index * 2] = x;
    dense[index * 2 + 1] = y;
    if (index > 0) {
      const dx = x - dense[(index - 1) * 2];
      const dy = y - dense[(index - 1) * 2 + 1];
      denseLengths[index] = denseLengths[index - 1] + Math.hypot(dx, dy);
    }
  }

  const perimeter = denseLengths[DENSE_SAMPLES];
  let cursor = 0;
  for (let index = 0; index <= count; index += 1) {
    const target = (index / count) * perimeter;
    while (cursor < DENSE_SAMPLES - 1 && denseLengths[cursor + 1] < target) cursor += 1;
    const span = denseLengths[cursor + 1] - denseLengths[cursor];
    const mix = span > 0 ? (target - denseLengths[cursor]) / span : 0;
    points[index * 2] = dense[cursor * 2] + (dense[(cursor + 1) * 2] - dense[cursor * 2]) * mix;
    points[index * 2 + 1] = dense[cursor * 2 + 1] + (dense[(cursor + 1) * 2 + 1] - dense[cursor * 2 + 1]) * mix;
    lengths[index] = target;
  }
  return { points, lengths };
}

/** Superellipse with both half extents reduced by `inset` (never below zero). */
export function insetShape(shape: SuperellipseShape, inset: number): SuperellipseShape {
  return { a: Math.max(shape.a - inset, 0), b: Math.max(shape.b - inset, 0), n: shape.n };
}

/** Superellipse scaled about its centre. */
export function scaleShape(shape: SuperellipseShape, scale: number): SuperellipseShape {
  return { a: shape.a * scale, b: shape.b * scale, n: shape.n };
}

/**
 * Point on the outline in direction `theta`, pushed outwards by `offset` metres along the
 * approximate normal. Used to place parts (pivots, buttons, sockets) on a shell's rim.
 */
export function outlinePointAt(shape: SuperellipseShape, theta: number, offset = 0): [number, number] {
  const [x, y] = superellipsePoint(shape, theta);
  const delta = 1e-3;
  const [x1, y1] = superellipsePoint(shape, theta - delta);
  const [x2, y2] = superellipsePoint(shape, theta + delta);
  const tx = x2 - x1;
  const ty = y2 - y1;
  const length = Math.hypot(tx, ty) || 1;
  return [x + (ty / length) * offset, y - (tx / length) * offset];
}
