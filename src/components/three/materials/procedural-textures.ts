import { fbm, smoothstep, tileFbm, tileNoise, valueNoise, worley } from "./noise";
import { heightToNormalData, sampleField } from "./texture-fields";
import type { TextureRecipe } from "./texture-recipe";

/**
 * Texture recipes, all generated in code (no image downloads). Sizes and tile lengths are chosen
 * so a 1600 px product render never magnifies a texel more than ~2x on a headphone-sized part.
 */

const FULL = 255;

// The packers write bytes in place (no array per texel): a 1024 px texture has a million texels.
function packGray(values: Float32Array): Uint8Array {
  const data = new Uint8Array(values.length * 4);
  for (let index = 0; index < values.length; index += 1) {
    const byte = Math.round(Math.min(Math.max(values[index], 0), 1) * FULL);
    data[index * 4] = byte;
    data[index * 4 + 1] = byte;
    data[index * 4 + 2] = byte;
    data[index * 4 + 3] = FULL;
  }
  return data;
}

/** Occlusion / roughness / metalness packed the way three reads them (R / G / B). */
function packOrm(roughness: Float32Array, metalness: Float32Array): Uint8Array {
  const data = new Uint8Array(roughness.length * 4);
  for (let index = 0; index < roughness.length; index += 1) {
    data[index * 4] = FULL;
    data[index * 4 + 1] = Math.round(roughness[index] * FULL);
    data[index * 4 + 2] = Math.round(metalness[index] * FULL);
    data[index * 4 + 3] = FULL;
  }
  return data;
}

// ───────────────────────────── Leather ─────────────────────────────

const LEATHER_SIZE = 512;
const LEATHER_CELLS = 26;

/** Pebbled grain: warped cells with soft creases between them. */
export const LEATHER_NORMAL: TextureRecipe = {
  key: "leather-normal",
  tileMetres: 0.018,
  create: () => {
    const field = sampleField(LEATHER_SIZE, LEATHER_SIZE, (u, v) => {
      const warpX = (fbm(u * 6, v * 6, 6, 3, 11) - 0.5) * 0.9;
      const warpY = (fbm(u * 6 + 3, v * 6 + 7, 6, 3, 23) - 0.5) * 0.9;
      const [nearest, second] = worley(u * LEATHER_CELLS + warpX, v * LEATHER_CELLS + warpY, LEATHER_CELLS, 7);
      const cell = smoothstep(0.0, 0.32, second - nearest);
      return cell * 0.85 + fbm(u * 64, v * 64, 64, 2, 5) * 0.15;
    });
    return { data: heightToNormalData(field, LEATHER_SIZE, LEATHER_SIZE, 2.4), width: LEATHER_SIZE, height: LEATHER_SIZE };
  },
};

// ───────────────────────────── Fabric ─────────────────────────────

const FABRIC_SIZE = 256;
const FABRIC_THREADS = 8;

/** Plain weave: warp and weft threads passing over and under each other, with loose fibres. */
export const FABRIC_NORMAL: TextureRecipe = {
  key: "fabric-normal",
  tileMetres: 0.0064,
  create: () => {
    const field = sampleField(FABRIC_SIZE, FABRIC_SIZE, (u, v) => {
      const tu = u * FABRIC_THREADS;
      const tv = v * FABRIC_THREADS;
      const column = Math.floor(tu);
      const row = Math.floor(tv);
      const acrossWarp = Math.sqrt(Math.max(Math.sin(Math.PI * (tu - column)), 0));
      const acrossWeft = Math.sqrt(Math.max(Math.sin(Math.PI * (tv - row)), 0));
      const warp = (0.55 + 0.45 * Math.cos(Math.PI * (tv + column))) * acrossWarp;
      const weft = (0.55 + 0.45 * Math.cos(Math.PI * (tu + row + 1))) * acrossWeft;
      const fibres = valueNoise(u * 128, v * 128, 128, 9);
      return Math.max(warp, weft) * 0.88 + fibres * 0.12;
    });
    return { data: heightToNormalData(field, FABRIC_SIZE, FABRIC_SIZE, 3.2), width: FABRIC_SIZE, height: FABRIC_SIZE };
  },
};

// ───────────────────────────── Brushed metal ─────────────────────────────

const BRUSHED_SIZE = 512;

function brushedStreaks(u: number, v: number): number {
  // Streaks run along u (slow variation) and change quickly across v: every row is its own streak.
  return (
    tileNoise(u, v, 2, 160, 41) * 0.5 +
    tileNoise(u, v, 4, 320, 43) * 0.3 +
    tileNoise(u, v, 8, 512, 47) * 0.2
  );
}

/** Roughness multiplier (G channel) with fine streaks along the brushing direction. */
export const BRUSHED_ROUGHNESS: TextureRecipe = {
  key: "brushed-orm",
  tileMetres: 0.05,
  create: () => {
    const streaks = sampleField(BRUSHED_SIZE, BRUSHED_SIZE, brushedStreaks);
    const roughness = streaks.map((value) => 0.62 + value * 0.38);
    const metalness = new Float32Array(streaks.length).fill(1);
    return { data: packOrm(roughness, metalness), width: BRUSHED_SIZE, height: BRUSHED_SIZE };
  },
};

export const BRUSHED_NORMAL: TextureRecipe = {
  key: "brushed-normal",
  tileMetres: 0.05,
  create: () => {
    const streaks = sampleField(BRUSHED_SIZE, BRUSHED_SIZE, brushedStreaks);
    return { data: heightToNormalData(streaks, BRUSHED_SIZE, BRUSHED_SIZE, 0.9), width: BRUSHED_SIZE, height: BRUSHED_SIZE };
  },
};

// ───────────────────────────── Knurling ─────────────────────────────

const KNURL_SIZE = 128;
const KNURL_RIDGES = 4;

/** Straight knurl ridges across u (use on lathe parts: u runs around the circumference). */
export const KNURL_NORMAL: TextureRecipe = {
  key: "knurl-normal",
  tileMetres: 0.0028,
  create: () => {
    const field = sampleField(KNURL_SIZE, KNURL_SIZE, (u) => 1 - Math.abs(Math.cos(Math.PI * KNURL_RIDGES * u)));
    return { data: heightToNormalData(field, KNURL_SIZE, KNURL_SIZE, 1.6), width: KNURL_SIZE, height: KNURL_SIZE };
  },
};

// ───────────────────────────── Wood ─────────────────────────────

const WOOD_SIZE = 1024;
/** Growth rings across one tile (0.2 m): about 6 mm apart, as in flat-cut walnut veneer. */
const WOOD_RINGS = 32;

/**
 * Flat-cut veneer. Growth rings run along v, each a band of earlywood darkening into a thin line
 * of latewood; the rings meander slowly along the board, sit at uneven spacing and differ in
 * strength. Every term repeats exactly once per tile on both axes, so the grain has no seam.
 */
function woodRings(u: number, v: number) {
  const meander = (tileFbm(u, v, 2, 2, 3, 61) - 0.5) * 2.4;
  const spacing = (tileNoise(u, v, 8, 1, 75) - 0.5) * 3;
  const jitter = (tileNoise(u, v, 12, 3, 63) - 0.5) * 0.5;
  const phase = u * WOOD_RINGS + meander + spacing + jitter;
  const ring = Math.floor(phase);
  const t = phase - ring;
  // At an integer lattice point the noise is one random value: a strength per ring.
  const strength = 0.35 + 0.65 * valueNoise(ring, 0, WOOD_RINGS, 65);
  const latewood = smoothstep(0.55, 0.9, t) * (1 - smoothstep(0.92, 1, t)) * strength;
  // Open pores, mostly in the earlywood: short dark dashes along the grain.
  const pores = smoothstep(0.8, 0.93, tileNoise(u, v, 520, 26, 71)) * (1 - t * 0.6);
  return { latewood, pores };
}

/** Colour multiplier for wood (rings, fibres, colour zones and pores) on top of the swatch colour. */
export const WOOD_COLOR: TextureRecipe = {
  key: "wood-color",
  tileMetres: 0.2,
  create: () => {
    const field = sampleField(WOOD_SIZE, WOOD_SIZE, (u, v) => {
      const { latewood, pores } = woodRings(u, v);
      const fibres = tileFbm(u, v, 180, 6, 2, 67);
      const zones = tileFbm(u, v, 6, 2, 2, 73);
      return 1 - latewood * 0.4 - (1 - fibres) * 0.08 - (1 - zones) * 0.3 - pores * 0.16;
    });
    return { data: packGray(field), width: WOOD_SIZE, height: WOOD_SIZE };
  },
};

/** Average of WOOD_COLOR, so materials can scale their colour back to the swatch. */
export const WOOD_COLOR_MEAN = 0.75;

export const WOOD_ORM: TextureRecipe = {
  key: "wood-orm",
  tileMetres: 0.2,
  create: () => {
    const roughness = sampleField(WOOD_SIZE / 2, WOOD_SIZE / 2, (u, v) => {
      const { latewood, pores } = woodRings(u, v);
      return 0.78 + pores * 0.22 - latewood * 0.08;
    });
    const metalness = new Float32Array(roughness.length);
    return { data: packOrm(roughness, metalness), width: WOOD_SIZE / 2, height: WOOD_SIZE / 2 };
  },
};

// ───────────────────────────── Perforated grille ─────────────────────────────

const GRILLE_SIZE = 512;
const GRILLE_COLUMNS = 10;
const GRILLE_HOLE_RADIUS = 0.3;

/** Distance (in hole pitches) from (u, v) to the nearest hole centre of a staggered grid. */
function holeDistance(u: number, v: number): number {
  const row = Math.floor(v * GRILLE_COLUMNS);
  const shift = row % 2 === 0 ? 0 : 0.5;
  const x = u * GRILLE_COLUMNS + shift;
  const fx = x - Math.floor(x) - 0.5;
  const fy = v * GRILLE_COLUMNS - row - 0.5;
  return Math.hypot(fx, fy);
}

function holeMask(u: number, v: number): number {
  const edge = 1.5 / (GRILLE_SIZE / GRILLE_COLUMNS);
  return 1 - smoothstep(GRILLE_HOLE_RADIUS - edge, GRILLE_HOLE_RADIUS + edge, holeDistance(u, v));
}

export const GRILLE_COLOR: TextureRecipe = {
  key: "grille-color",
  tileMetres: 0.014,
  create: () => {
    const field = sampleField(GRILLE_SIZE, GRILLE_SIZE, (u, v) => 1 - holeMask(u, v) * 0.94);
    return { data: packGray(field), width: GRILLE_SIZE, height: GRILLE_SIZE };
  },
};

export const GRILLE_ORM: TextureRecipe = {
  key: "grille-orm",
  tileMetres: 0.014,
  create: () => {
    const holes = sampleField(GRILLE_SIZE, GRILLE_SIZE, holeMask);
    const roughness = holes.map((hole) => 0.7 + hole * 0.3);
    const metalness = holes.map((hole) => 1 - hole);
    return { data: packOrm(roughness, metalness), width: GRILLE_SIZE, height: GRILLE_SIZE };
  },
};

export const GRILLE_NORMAL: TextureRecipe = {
  key: "grille-normal",
  tileMetres: 0.014,
  create: () => {
    const field = sampleField(GRILLE_SIZE, GRILLE_SIZE, (u, v) => 1 - holeMask(u, v));
    return { data: heightToNormalData(field, GRILLE_SIZE, GRILLE_SIZE, 1.2), width: GRILLE_SIZE, height: GRILLE_SIZE };
  },
};
