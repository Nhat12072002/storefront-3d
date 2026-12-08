/**
 * Small deterministic noise kit for procedural textures. Everything tiles (periodic lattices), so
 * the textures repeat without seams, and everything is seeded, so renders are reproducible.
 */

const HASH_PRIME_X = 374_761_393;
const HASH_PRIME_Y = 668_265_263;
const HASH_PRIME_SEED = 1_442_695_041;
const HASH_MIX = 1_274_126_177;
const UINT32_RANGE = 4_294_967_296;

function wrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/** Uniform value in [0, 1) for an integer lattice point. */
export function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, HASH_PRIME_X) ^ Math.imul(iy, HASH_PRIME_Y) ^ Math.imul(seed, HASH_PRIME_SEED);
  h = Math.imul(h ^ (h >>> 13), HASH_MIX);
  h ^= h >>> 16;
  return (h >>> 0) / UINT32_RANGE;
}

function smootherstep(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Periodic value noise in [0, 1]; `x`, `y` in lattice units, repeating every `period` units. */
export function valueNoise(x: number, y: number, period: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smootherstep(x - x0);
  const fy = smootherstep(y - y0);
  const ax = wrap(x0, period);
  const ay = wrap(y0, period);
  const bx = wrap(x0 + 1, period);
  const by = wrap(y0 + 1, period);
  const top = hash2(ax, ay, seed) + (hash2(bx, ay, seed) - hash2(ax, ay, seed)) * fx;
  const bottom = hash2(ax, by, seed) + (hash2(bx, by, seed) - hash2(ax, by, seed)) * fx;
  return top + (bottom - top) * fy;
}

/** Fractal sum of periodic value noise, normalised to [0, 1]. */
export function fbm(x: number, y: number, period: number, octaves: number, seed: number): number {
  let sum = 0;
  let amplitude = 1;
  let total = 0;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += valueNoise(x * frequency, y * frequency, period * frequency, seed + octave * 31) * amplitude;
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return sum / total;
}

/**
 * Periodic Worley (cellular) noise. Returns the distances to the nearest and second nearest
 * feature points, in cell units. `cells` cells per period on both axes.
 */
export function worley(x: number, y: number, cells: number, seed: number): [number, number] {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let nearest = Number.POSITIVE_INFINITY;
  let second = Number.POSITIVE_INFINITY;
  for (let oy = -1; oy <= 1; oy += 1) {
    for (let ox = -1; ox <= 1; ox += 1) {
      const gx = cx + ox;
      const gy = cy + oy;
      const wx = wrap(gx, cells);
      const wy = wrap(gy, cells);
      const px = gx + hash2(wx, wy, seed);
      const py = gy + hash2(wx, wy, seed + 17);
      const distance = Math.hypot(px - x, py - y);
      if (distance < nearest) {
        second = nearest;
        nearest = distance;
      } else if (distance < second) {
        second = distance;
      }
    }
  }
  return [nearest, second];
}

export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(Math.max((value - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}
