import { smoothstep, valueNoise, worley } from "./noise";
import { heightToNormalData, sampleField } from "./texture-fields";
import type { TextureRecipe } from "./texture-recipe";

/**
 * Texture recipes of the headphone stands: the veneer plies on the edge of a bent lamination and
 * the cork pads under their bases. Generated in code like every other texture of the library.
 */

const FULL = 255;

function packGray(values: Float32Array): Uint8Array {
  const data = new Uint8Array(values.length * 4);
  values.forEach((value, index) => {
    const byte = Math.round(Math.min(Math.max(value, 0), 1) * FULL);
    data.set([byte, byte, byte, FULL], index * 4);
  });
  return data;
}

// ───────────────────────────── Laminate edge ─────────────────────────────

const LAMINATE_SIZE = 256;
/** Veneers per tile; with a 6 mm tile each ply is 0.6 mm, the usual thickness for bent work. */
const LAMINATE_PLIES = 10;
/** Share of a ply taken by the dark glue line at its boundary. */
const GLUE_SHARE = 0.07;

/**
 * Colour multiplier for the edge of a bent lamination: plies stacked across u (the thickness of
 * the strip), each a slightly different tone, separated by thin dark glue lines, with long grain
 * running along v.
 */
export const LAMINATE_EDGE_COLOR: TextureRecipe = {
  key: "headphone-stand-laminate-edge",
  tileMetres: 0.006,
  create: () => {
    const field = sampleField(LAMINATE_SIZE, LAMINATE_SIZE, (u, v) => {
      const position = u * LAMINATE_PLIES;
      const ply = Math.floor(position);
      const within = position - ply;
      const tone = 0.9 + (valueNoise(ply * 7.3, 0.5, LAMINATE_PLIES * 8, 83) - 0.5) * 0.22;
      // Mostly lines along v (continuous long grain), a little fine noise on top; both tile.
      const grain = (valueNoise(u * 64, 0.5, 64, 89) * 0.7 + valueNoise(u * 64, v * 64, 64, 91) * 0.3 - 0.5) * 0.16;
      const glue = 1 - smoothstep(0, GLUE_SHARE, Math.min(within, 1 - within));
      return tone + grain - glue * 0.42;
    });
    return { data: packGray(field), width: LAMINATE_SIZE, height: LAMINATE_SIZE };
  },
};

/** Average of LAMINATE_EDGE_COLOR, so a material can scale its colour back to the swatch. */
export const LAMINATE_EDGE_MEAN = 0.875;

// ───────────────────────────── Cork ─────────────────────────────

const CORK_SIZE = 256;
/** Granules per tile; with a 20 mm tile a granule is about 1 mm, like agglomerated cork sheet. */
const CORK_CELLS = 20;

function corkSample(u: number, v: number) {
  const [nearest, second] = worley(u * CORK_CELLS, v * CORK_CELLS, CORK_CELLS, 97);
  const border = smoothstep(0, 0.16, second - nearest);
  const granule = valueNoise(Math.floor(u * CORK_CELLS * 3), Math.floor(v * CORK_CELLS * 3), CORK_CELLS * 3, 101);
  const pore = smoothstep(0.78, 0.92, valueNoise(u * 140, v * 140, 140, 103));
  return { border, granule, pore };
}

/** Colour multiplier: granules of slightly different tone, darker seams and pores. */
export const CORK_COLOR: TextureRecipe = {
  key: "headphone-stand-cork-color",
  tileMetres: 0.02,
  create: () => {
    const field = sampleField(CORK_SIZE, CORK_SIZE, (u, v) => {
      const { border, granule, pore } = corkSample(u, v);
      return 0.82 + granule * 0.22 - (1 - border) * 0.2 - pore * 0.28;
    });
    return { data: packGray(field), width: CORK_SIZE, height: CORK_SIZE };
  },
};

/** Average of CORK_COLOR. */
export const CORK_COLOR_MEAN = 0.868;

export const CORK_NORMAL: TextureRecipe = {
  key: "headphone-stand-cork-normal",
  tileMetres: 0.02,
  create: () => {
    const field = sampleField(CORK_SIZE, CORK_SIZE, (u, v) => {
      const { border, granule, pore } = corkSample(u, v);
      return border * 0.6 + granule * 0.3 - pore * 0.4;
    });
    return { data: heightToNormalData(field, CORK_SIZE, CORK_SIZE, 1.8), width: CORK_SIZE, height: CORK_SIZE };
  },
};
