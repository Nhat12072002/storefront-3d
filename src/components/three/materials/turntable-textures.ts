import { hash2, smoothstep, valueNoise } from "./noise";
import { heightToNormalData, sampleField } from "./texture-fields";
import type { TextureRecipe } from "./texture-recipe";

/**
 * Vinyl record surface, generated in code (no image downloads).
 *
 * A record reads as vinyl in a product shot through two effects: the radial streak of light its
 * concentric grooves throw (anisotropy on the material does that) and the rings of the silent
 * gaps between tracks, which are smooth and mirror the light differently from the grooved music.
 * These recipes only vary across the grooves: on the record's lathe, v runs along the radius from
 * the outer edge of the playing area inwards, so one tile spans the whole playing band once and
 * the texture is constant around the record.
 */

const FULL = 255;
const WIDTH = 4;
const ROWS = 1024;

/** Radial width of the playing area of a 12 in LP (lead-in to run-out), metres. */
export const RECORD_PLAYING_BAND = 0.088;

/** Silent gaps between tracks, as shares of the playing band from the outer edge. */
const TRACK_GAPS = [0.175, 0.335, 0.47, 0.6, 0.735, 0.85];
const GAP_HALF_WIDTH = 0.0055;
/** Smooth lead-in groove at the outer edge and run-out after the last track. */
const LEAD_IN = 0.022;
const RUN_OUT = 0.965;
const EDGE_SOFTNESS = 0.0025;

/** 0 in grooved music, 1 in the smooth bands (gaps, lead-in, run-out). */
function smoothBand(v: number): number {
  let band = 1 - smoothstep(LEAD_IN - EDGE_SOFTNESS, LEAD_IN + EDGE_SOFTNESS, v);
  band = Math.max(band, smoothstep(RUN_OUT - EDGE_SOFTNESS, RUN_OUT + EDGE_SOFTNESS, v));
  for (const gap of TRACK_GAPS) {
    const distance = Math.abs(v - gap);
    band = Math.max(band, 1 - smoothstep(GAP_HALF_WIDTH - EDGE_SOFTNESS, GAP_HALF_WIDTH, distance));
  }
  return band;
}

/** Loud passages cut wider grooves: a slow variation of the sheen within each track. */
function dynamics(v: number): number {
  return valueNoise(0, v * 48, 48, 131) * 0.7 + valueNoise(0, v * 160, 160, 137) * 0.3;
}

/** Roughness multiplier (G channel): grooved music scatters, the smooth bands mirror. */
export const RECORD_GROOVES_ORM: TextureRecipe = {
  key: "turntable-record-orm",
  tileMetres: RECORD_PLAYING_BAND,
  create: () => {
    const field = sampleField(WIDTH, ROWS, (_u, v) => {
      const grooved = 0.82 + dynamics(v) * 0.28;
      return grooved + (0.36 - grooved) * smoothBand(v);
    });
    const data = new Uint8Array(field.length * 4);
    field.forEach((value, index) => data.set([FULL, Math.round(Math.min(value, 1) * FULL), 0, FULL], index * 4));
    return { data, width: WIDTH, height: ROWS };
  },
};

/** The smooth bands lie a hair below the grooved music, so their edges draw fine rings. */
export const RECORD_GROOVES_NORMAL: TextureRecipe = {
  key: "turntable-record-normal",
  tileMetres: RECORD_PLAYING_BAND,
  create: () => {
    const field = sampleField(WIDTH, ROWS, (_u, v) => 1 - smoothBand(v) * 0.6 + dynamics(v) * 0.08);
    return { data: heightToNormalData(field, WIDTH, ROWS, 2.2), width: WIDTH, height: ROWS };
  },
};

// ───────────────────────────── Record label print ─────────────────────────────

/**
 * Print on the record's paper label, as an ink mask (1 = ink). The label's UVs are polar: u once
 * round the record from the front (0) through the right (0.25), v the radius as a share of the
 * label's radius. The print is a label's usual furniture without any real words: a ruled rim,
 * small print round the edge, title lines behind the spindle, a track list in front of it, the
 * speed and side, an emblem and a ring round the centre hole. The "text" is blocky glyphs of
 * random 3 × 5 bitmaps with word spaces, which reads as print at product-shot sizes.
 */
const LABEL_AROUND = 2048;
const LABEL_RADIAL = 512;
const WORD_SPACE = 0.17;
/** Share of a glyph cell left blank on each side (letter spacing). */
const GLYPH_GAP = 0.14;
const GLYPH_FILL = 0.56;
const GLYPH_COLUMNS = 3;
const GLYPH_ROWS = 5;

interface PrintLine {
  /** Centre of the line round the label (share of a turn) and its length (share of a turn). */
  at: number;
  span: number;
  /** Radial extent, as shares of the label's radius. */
  inner: number;
  outer: number;
  glyphs: number;
  seed: number;
}

const LABEL_LINES: readonly PrintLine[] = [
  { at: 0.5, span: 0.8, inner: 0.858, outer: 0.89, glyphs: 220, seed: 11 },
  { at: 0.5, span: 0.17, inner: 0.62, outer: 0.73, glyphs: 11, seed: 23 },
  { at: 0.5, span: 0.14, inner: 0.52, outer: 0.575, glyphs: 15, seed: 29 },
  { at: 0, span: 0.2, inner: 0.6, outer: 0.635, glyphs: 26, seed: 37 },
  { at: 0, span: 0.18, inner: 0.535, outer: 0.57, glyphs: 22, seed: 41 },
  { at: 0, span: 0.16, inner: 0.47, outer: 0.505, glyphs: 19, seed: 43 },
  { at: 0.25, span: 0.05, inner: 0.36, outer: 0.44, glyphs: 3, seed: 53 },
  { at: 0.75, span: 0.03, inner: 0.36, outer: 0.44, glyphs: 1, seed: 59 },
];

/** Ruled rings (inner and outer radius shares): a double rule at the rim, one round the hole. */
const LABEL_RINGS: ReadonlyArray<readonly [number, number]> = [
  [0.932, 0.944],
  [0.912, 0.917],
  [0.205, 0.218],
];

/** Emblem behind the spindle: a ring with a dot, centre and radii in label-radius shares. */
const EMBLEM = { distance: 0.36, ring: [0.032, 0.07], dot: 0.016 } as const;

/** Signed share of a turn in [−0.5, 0.5). */
function turnOffset(share: number): number {
  return share - Math.round(share);
}

function lineInk(around: number, rho: number, line: PrintLine): boolean {
  const t = turnOffset(around - line.at) / line.span + 0.5;
  const s = (rho - line.inner) / (line.outer - line.inner);
  if (t < 0 || t >= 1 || s < 0 || s >= 1) return false;
  const cell = t * line.glyphs;
  const glyph = Math.floor(cell);
  if (line.glyphs > GLYPH_ROWS && hash2(glyph, 0, line.seed) < WORD_SPACE) return false;
  const x = (cell - glyph - GLYPH_GAP) / (1 - 2 * GLYPH_GAP);
  if (x < 0 || x >= 1) return false;
  const column = glyph * GLYPH_COLUMNS + Math.floor(x * GLYPH_COLUMNS);
  return hash2(column, Math.floor(s * GLYPH_ROWS), line.seed + 1) < GLYPH_FILL;
}

function labelInk(around: number, rho: number): number {
  if (LABEL_RINGS.some(([inner, outer]) => rho >= inner && rho < outer)) return 1;
  if (LABEL_LINES.some((line) => lineInk(around, rho, line))) return 1;
  const angle = around * Math.PI * 2;
  const distance = Math.hypot(rho * Math.sin(angle), rho * Math.cos(angle) + EMBLEM.distance);
  const inRing = distance >= EMBLEM.ring[0] && distance < EMBLEM.ring[1];
  return inRing || distance < EMBLEM.dot ? 1 : 0;
}

/** Ink mask of the label's print (all channels; materials use it as an alpha map). */
export const RECORD_LABEL_PRINT: TextureRecipe = {
  key: "turntable-label-print",
  // The label's UVs are already shares (of a turn, of the radius): one tile covers the label.
  tileMetres: 1,
  create: () => {
    const field = sampleField(LABEL_AROUND, LABEL_RADIAL, labelInk);
    const data = new Uint8Array(field.length * 4);
    field.forEach((value, index) => {
      const byte = Math.round(value * FULL);
      data.set([byte, byte, byte, FULL], index * 4);
    });
    return { data, width: LABEL_AROUND, height: LABEL_RADIAL };
  },
};
