import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { mergeParts } from "../../geometry/parts";
import { buildRectSlab } from "../../geometry/rect-loft";
import { buildSlab } from "../../geometry/rounded-slab";
import { filletProfile } from "./fillet-profile";
import { buildGlyph, type GlyphName } from "./glyphs";
import type { PortableSize } from "./layout";

/**
 * Capsule speaker lying on its side (shape "pill"): a knitted fabric tube between two turned end
 * caps, each holding a passive radiator in a recess. A flat silicone spine on top carries the
 * keys; a rubber strip underneath keeps it from rolling. The long axis runs along X.
 *
 * Lathe parts are turned around +Y with the cap's inner rim at height 0 and its end face at
 * `capLength`, then laid along ±X.
 */
export const PILL = {
  /** Lift of the body by the rubber strip under it. */
  foot: 0.0016,
  capLength: 0.021,
  /** The cap rim stands proud of the fabric it clamps. */
  capOverlap: 0.0006,
  /** Round-over of the cap's outer edge (the end face keeps a flat ring round the radiator). */
  capFillet: 0.0055,
  radiatorRadius: 0.0225,
  surround: 0.0042,
  radiatorRecess: 0.0022,
  spine: { length: 0.118, width: 0.021, radius: 0.0075, proud: 0.0021 },
  keyRadius: 0.0056,
  keyHeight: 0.0013,
  keyPitch: 0.0205,
  ledInset: 0.0055,
  footStrip: { length: 0.13, width: 0.016, radius: 0.006 },
} as const;

/** Keys along the spine, left to right, and the symbols on them. */
const KEYS: readonly GlyphName[] = ["bluetooth", "minus", "play", "plus", "power"];
const SEGMENTS = 128;
const QUARTER_TURN = Math.PI / 2;
const MARK_SIZE = 0.0085;

export interface PillLayout {
  radius: number;
  axisY: number;
  /** Half length of the whole speaker, end face to end face. */
  half: number;
  /** Top of the spine, where the keys stand. */
  spineTop: number;
}

export function pillLayout(size: PortableSize): PillLayout {
  const radius = (Math.min(size.height, size.depth) - PILL.foot) / 2;
  const axisY = PILL.foot + radius;
  return { radius, axisY, half: size.width / 2, spineTop: axisY + radius + PILL.spine.proud };
}

export interface PillGeometries {
  fabric: BufferGeometry;
  caps: BufferGeometry;
  surrounds: BufferGeometry;
  radiators: BufferGeometry;
  spine: BufferGeometry;
  glyphs: BufferGeometry;
  led: BufferGeometry;
  foot: BufferGeometry;
}

/** A lathe part turned around +Y, laid on the axis with its height pointing out of the `side` end. */
function onEnd(part: BufferGeometry, side: -1 | 1, layout: PillLayout): BufferGeometry {
  return part
    .rotateZ(-side * QUARTER_TURN)
    .translate(side * (layout.half - PILL.capLength), layout.axisY, 0);
}

function bothEnds(build: () => BufferGeometry, layout: PillLayout): BufferGeometry {
  return mergeParts([onEnd(build(), -1, layout), onEnd(build(), 1, layout)]);
}

function capProfile(radius: number): LathePoint[] {
  const rim = radius + PILL.capOverlap;
  const floor = PILL.capLength - PILL.radiatorRecess;
  return filletProfile([
    [radius - 0.0025, 0],
    [rim, 0, 0.0005],
    [rim, PILL.capLength, PILL.capFillet],
    [PILL.radiatorRadius + 0.0016, PILL.capLength, 0.0008],
    [PILL.radiatorRadius + 0.0004, floor, 0.0003],
    [PILL.radiatorRadius - 0.0004, floor],
  ]);
}

/** Half-roll rubber surround of the passive radiator, standing on the recess floor. */
function surroundProfile(): LathePoint[] {
  const floor = PILL.capLength - PILL.radiatorRecess;
  const centre = PILL.radiatorRadius - PILL.surround / 2;
  const points: LathePoint[] = [];
  const steps = 14;
  for (let step = 0; step <= steps; step += 1) {
    const angle = (step / steps) * Math.PI;
    points.push([centre + (PILL.surround / 2) * Math.cos(angle), floor - 0.0002 + PILL.surround * 0.36 * Math.sin(angle)]);
  }
  return points;
}

/** Radiator plate: a shallow dome inside the surround, carrying the brand mark. */
function radiatorPlate(): BufferGeometry {
  const radius = PILL.radiatorRadius - PILL.surround + 0.0003;
  return buildLathe(roundedDiscProfile(radius, 0.0012, 0.0004), 96).translate(0, PILL.capLength - PILL.radiatorRecess - 0.0004, 0);
}

function marks(layout: PillLayout): BufferGeometry {
  const face = layout.half - PILL.radiatorRecess + 0.0008 + 0.00002;
  return mergeParts(
    ([-1, 1] as const).map((side) =>
      buildGlyph("mark", MARK_SIZE)
        .rotateY(side * QUARTER_TURN)
        .translate(side * face, layout.axisY, 0),
    ),
  );
}

/** Flat silicone spine sunk into the top of the fabric tube; its long edges meet the curve. */
function spine(layout: PillLayout): BufferGeometry {
  const { length, width, radius, proud } = PILL.spine;
  const sink = layout.radius - Math.sqrt(layout.radius ** 2 - (width / 2) ** 2) + 0.0003;
  return buildRectSlab({
    outline: { halfWidth: length / 2, halfHeight: width / 2, radius },
    back: 0,
    front: proud + sink,
    backRadius: 0,
    frontRadius: 0.0013,
  })
    .rotateX(-QUARTER_TURN)
    .translate(0, layout.axisY + layout.radius - sink, 0);
}

function keyX(index: number): number {
  return (index - (KEYS.length - 1) / 2) * PILL.keyPitch;
}

function keys(layout: PillLayout): BufferGeometry[] {
  return KEYS.map((name, index) => {
    const size = name === "play" ? PILL.keyRadius * 1.12 : PILL.keyRadius;
    return buildSlab({ shape: { a: size, b: size, n: 2 }, thickness: PILL.keyHeight + 0.0003, backRadius: 0.0002, frontRadius: 0.0007, frontDome: 0.0002 }, 64)
      .rotateX(-QUARTER_TURN)
      .translate(keyX(index), layout.spineTop - 0.0003, 0);
  });
}

function keyGlyphs(layout: PillLayout): BufferGeometry[] {
  const top = layout.spineTop + PILL.keyHeight + 0.0001;
  return KEYS.map((name, index) =>
    buildGlyph(name, name === "power" ? 0.0048 : 0.0042)
      .rotateX(-QUARTER_TURN)
      .translate(keyX(index), top, 0),
  );
}

export function buildPillGeometries(size: PortableSize): PillGeometries {
  const layout = pillLayout(size);
  const fabricHalf = layout.half - PILL.capLength + 0.0012;
  const strip = PILL.footStrip;
  const stripSink = layout.radius - Math.sqrt(layout.radius ** 2 - (strip.width / 2) ** 2) + 0.0003;
  return {
    fabric: buildLathe(
      [
        [layout.radius, -fabricHalf],
        [layout.radius, fabricHalf],
      ],
      SEGMENTS,
    )
      .rotateZ(-QUARTER_TURN)
      .translate(0, layout.axisY, 0),
    caps: bothEnds(() => buildLathe(capProfile(layout.radius), SEGMENTS), layout),
    surrounds: bothEnds(() => buildLathe(surroundProfile(), 96), layout),
    radiators: bothEnds(radiatorPlate, layout),
    spine: mergeParts([spine(layout), ...keys(layout)]),
    glyphs: mergeParts([...keyGlyphs(layout), marks(layout)]),
    led: buildLathe(roundedDiscProfile(0.0009, 0.0004, 0.00025), 24).translate(
      PILL.spine.length / 2 - PILL.ledInset,
      layout.spineTop - 0.0001,
      0,
    ),
    foot: buildRectSlab({
      outline: { halfWidth: strip.length / 2, halfHeight: strip.width / 2, radius: strip.radius },
      back: 0,
      front: PILL.foot + stripSink,
      backRadius: 0.0004,
      frontRadius: 0,
    }).rotateX(-QUARTER_TURN),
  };
}
