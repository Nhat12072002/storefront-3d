import { Matrix4, TorusGeometry, type BufferGeometry } from "three";

import { mergeParts } from "../../geometry/parts";
import { buildSlab } from "../../geometry/rounded-slab";
import { addTangents } from "../../geometry/tangents";

/**
 * Button symbols moulded in relief on silicone keys (or printed on metal ones): plus, minus,
 * power, Bluetooth, play and the brand mark, plus the signal-strength bars of a radio display.
 * Built flat in the XY plane facing +Z, centred on the origin, from z = 0 up to the relief height;
 * `size` is the symbol's full height in metres.
 */
export type GlyphName = "plus" | "minus" | "power" | "bluetooth" | "play" | "mark" | "signal";

/** Stroke width and relief as shares of the symbol size (a 5 mm symbol has 0.75 mm strokes). */
const STROKE_SHARE = 0.15;
const RELIEF = 0.0002;
const BAR_SEGMENTS = 20;
const ARC_SEGMENTS = 28;
/** Openings of the power symbol's ring (at the top) and of the brand mark's "C" (at the right), radians. */
const POWER_GAP = 1.15;
const MARK_GAP = 1.5;

type Segment = readonly [x1: number, y1: number, x2: number, y2: number];

/** Glyph strokes in a unit box (−0.5..0.5 on both axes). */
const STROKES: Record<Exclude<GlyphName, "power" | "mark">, readonly Segment[]> = {
  minus: [[-0.45, 0, 0.45, 0]],
  plus: [
    [-0.45, 0, 0.45, 0],
    [0, -0.45, 0, 0.45],
  ],
  bluetooth: [
    [-0.04, -0.5, -0.04, 0.5],
    [-0.04, 0.5, 0.26, 0.24],
    [0.26, 0.24, -0.3, -0.22],
    [-0.04, -0.5, 0.26, -0.24],
    [0.26, -0.24, -0.3, 0.22],
  ],
  play: [
    [-0.28, -0.42, -0.28, 0.42],
    [-0.28, 0.42, 0.42, 0],
    [0.42, 0, -0.28, -0.42],
  ],
  // Four bars rising to the right, as on a tuner's reception meter.
  signal: [
    [-0.39, -0.42, -0.39, -0.2],
    [-0.13, -0.42, -0.13, 0.02],
    [0.13, -0.42, 0.13, 0.24],
    [0.39, -0.42, 0.39, 0.45],
  ],
};

/** Stroke between two points in metres, with rounded-square ends (a dot when both points meet). */
function strokeBetween(x1: number, y1: number, x2: number, y2: number, width: number): BufferGeometry {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const geometry = buildSlab(
    { shape: { a: length / 2 + width / 2, b: width / 2, n: 3 }, thickness: RELIEF, backRadius: 0, frontRadius: RELIEF * 0.7 },
    BAR_SEGMENTS,
    "planar",
  );
  geometry.rotateZ(Math.atan2(y2 - y1, x2 - x1));
  geometry.translate((x1 + x2) / 2, (y1 + y2) / 2, 0);
  return geometry;
}

function bar([x1, y1, x2, y2]: Segment, size: number, width: number): BufferGeometry {
  return strokeBetween(x1 * size, y1 * size, x2 * size, y2 * size, width);
}

/** Open ring flattened to the relief height; `gapAt` is the direction of the opening (radians). */
function openRing(radius: number, stroke: number, gapAt: number, gap: number): BufferGeometry {
  const ring = new TorusGeometry(radius, stroke / 2, 8, ARC_SEGMENTS, Math.PI * 2 - gap);
  ring.rotateZ(gapAt + gap / 2);
  ring.scale(1, 1, RELIEF / stroke);
  ring.translate(0, 0, RELIEF / 2);
  return addTangents(ring);
}

function glyphParts(name: GlyphName, size: number, stroke: number): BufferGeometry[] {
  if (name === "power") {
    return [openRing(size * 0.36, stroke, Math.PI / 2, POWER_GAP).translate(0, -size * 0.06, 0), bar([0, 0.5, 0, 0.02], size, stroke)];
  }
  // Brand mark: a "C" with a dot in its mouth.
  if (name === "mark") return [openRing(size * 0.42, stroke, 0, MARK_GAP), bar([0.2, 0, 0.2, 0], size, stroke * 1.3)];
  return STROKES[name].map((segment) => bar(segment, size, stroke));
}

export function buildGlyph(name: GlyphName, size: number): BufferGeometry {
  return mergeParts(glyphParts(name, size, size * STROKE_SHARE));
}

// ───────────────────────────── Display digits ─────────────────────────────

/** Lit segments of each digit: a top, b upper right, c lower right, d bottom, e lower left, f upper left, g middle. */
const SEVEN_SEGMENT: Partial<Record<string, string>> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abdeg",
  "3": "abcdg",
  "4": "bcfg",
  "5": "acdfg",
  "6": "acdefg",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
};
/** Segment ends in a unit cell (x across the digit, y up it). */
const SEGMENT_ENDS: Record<string, Segment> = {
  a: [0, 1, 1, 1],
  b: [1, 1, 1, 0.5],
  c: [1, 0.5, 1, 0],
  d: [0, 0, 1, 0],
  e: [0, 0.5, 0, 0],
  f: [0, 1, 0, 0.5],
  g: [0, 0.5, 1, 0.5],
};
/** Digit width, stroke and advance as shares of the digit height; segment ends stop short of each other. */
const DIGIT_WIDTH = 0.5;
const DIGIT_STROKE = 0.12;
const DIGIT_ADVANCE = 0.78;
const SEGMENT_GAP = 0.75;
/** Forward lean of the digits (x shift per unit of height), as on most segment displays. */
const DIGIT_SLANT = 0.1;

/**
 * Seven-segment readout ("98.4") in the XY plane facing +Z: baseline at y = 0, starting at x = 0
 * and running along +X. `height` is the digit height in metres; unknown characters are skipped.
 */
export function buildDigits(text: string, height: number): BufferGeometry {
  const width = height * DIGIT_WIDTH;
  const line = height * DIGIT_STROKE;
  const gap = line * SEGMENT_GAP;
  const parts: BufferGeometry[] = [];
  let x = 0;
  text.split("").forEach((character) => {
    if (character === ".") {
      parts.push(strokeBetween(x + line * 0.4, 0, x + line * 0.4, 0, line * 1.15));
      x += line * 2.2;
      return;
    }
    const segments = SEVEN_SEGMENT[character];
    if (segments === undefined) return;
    segments.split("").forEach((name) => {
      const [u1, v1, u2, v2] = SEGMENT_ENDS[name];
      const length = Math.hypot((u2 - u1) * width, (v2 - v1) * height);
      const along = gap / length;
      parts.push(
        strokeBetween(
          x + (u1 + (u2 - u1) * along) * width,
          (v1 + (v2 - v1) * along) * height,
          x + (u2 - (u2 - u1) * along) * width,
          (v2 - (v2 - v1) * along) * height,
          line,
        ),
      );
    });
    x += width + height * (DIGIT_ADVANCE - DIGIT_WIDTH) + line;
  });
  const merged = mergeParts(parts);
  merged.applyMatrix4(new Matrix4().makeShear(DIGIT_SLANT, 0, 0, 0, 0, 0));
  merged.computeBoundingBox();
  return merged;
}
