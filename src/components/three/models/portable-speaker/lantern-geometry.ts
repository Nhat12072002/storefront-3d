import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { mergeParts } from "../../geometry/parts";
import { buildSlab } from "../../geometry/rounded-slab";
import { completeSteps } from "../shared/geometry-prebuild";
import { buildKnob } from "../shared/knob-geometry";
import { filletProfile } from "./fillet-profile";
import { buildGlyph } from "./glyphs";
import type { PortableSize } from "./layout";

/**
 * Calder Lantern: a tapered anodised body with a perforated band for the two outward drivers, a
 * collar, a frosted diffuser lit by the LED ring, and a cap with the dimmer dial and the pivots of
 * the leather handle. Lathes around +Y, standing on four rubber feet (the woofer fires down into
 * the gap under the body).
 *
 * Heights are shares of the overall height with the handle up, radii shares of the radius, so a
 * catalog size scales the whole lantern; small hardware keeps its real size.
 */
export const LANTERN = {
  feet: 0.006,
  /** Body bottom radius and how much it narrows toward the shoulder. */
  taper: 0.06,
  grilleBottom: 0.13,
  grilleTop: 0.43,
  shoulder: 0.535,
  collarTop: 0.565,
  capBottom: 0.705,
  capTop: 0.775,
  collarRadius: 0.82,
  diffuserRadius: 0.74,
  diffuserBulge: 0.022,
  capRadius: 0.8,
  baseFillet: 0.008,
  shoulderFillet: 0.012,
  seamFillet: 0.0008,
  seamInset: 0.002,
  trimHeight: 0.0026,
  trimInset: 0.0003,
  grilleRecess: 0.0009,
  dial: { radius: 0.02, height: 0.0072, ridges: 60 },
  boss: { radius: 0.0062, proud: 0.0026 },
  keyRadius: 0.0042,
  keyRing: 0.035,
  keyAzimuth: 0.62,
} as const;

const SEGMENTS = 144;
const DIFFUSER_ROWS = 14;
const MARK_SIZE = 0.0072;
const DIAL_MARK_AZIMUTH = 0.5;
/** The dial's dished top is this much below its rim where the pointer dot sits. */
const DIAL_MARK_SINK = 0.00018;

export interface LanternGeometries {
  body: BufferGeometry;
  grille: BufferGeometry;
  /** Grille trims, collar, cap, pivot bosses and keys (accent). */
  trims: BufferGeometry;
  dial: BufferGeometry;
  diffuser: BufferGeometry;
  /** Key symbols, the dial's pointer dot and the brand mark (detail). */
  glyphs: BufferGeometry;
  feet: BufferGeometry;
  /** Opening of the down-firing woofer under the body. */
  port: BufferGeometry;
}

export function lanternHeights(size: PortableSize) {
  const h = size.height;
  return {
    grilleBottom: h * LANTERN.grilleBottom,
    grilleTop: h * LANTERN.grilleTop,
    shoulder: h * LANTERN.shoulder,
    collarTop: h * LANTERN.collarTop,
    capBottom: h * LANTERN.capBottom,
    capTop: h * LANTERN.capTop,
  };
}

/** Radius of the tapered body at height `y`. */
function bodyRadius(size: PortableSize, y: number): number {
  const radius = size.width / 2;
  const t = (y - LANTERN.feet) / (size.height * LANTERN.shoulder - LANTERN.feet);
  return radius * (1 - LANTERN.taper * t);
}

function buildBody(size: PortableSize): BufferGeometry {
  const radius = size.width / 2;
  const y = lanternHeights(size);
  const upperStart = y.grilleTop + LANTERN.trimHeight;
  const collarFoot = radius * LANTERN.collarRadius;
  const lower = filletProfile([
    [0, LANTERN.feet],
    [bodyRadius(size, LANTERN.feet), LANTERN.feet, LANTERN.baseFillet],
    [bodyRadius(size, y.grilleBottom), y.grilleBottom, LANTERN.seamFillet],
    [bodyRadius(size, y.grilleBottom) - LANTERN.seamInset, y.grilleBottom],
  ]);
  const upper = filletProfile([
    [bodyRadius(size, upperStart) - LANTERN.seamInset, upperStart],
    [bodyRadius(size, upperStart), upperStart, LANTERN.seamFillet],
    [bodyRadius(size, y.shoulder), y.shoulder, LANTERN.shoulderFillet],
    [collarFoot, y.shoulder + LANTERN.shoulderFillet * 0.35],
  ]);
  return mergeParts([buildLathe(lower, SEGMENTS), buildLathe(upper, SEGMENTS)]);
}

function ring(outer: number, inner: number, bottom: number, top: number, fillet: number): BufferGeometry {
  return buildLathe(
    filletProfile([
      [inner, bottom],
      [outer, bottom, fillet],
      [outer, top, fillet],
      [inner, top],
    ]),
    SEGMENTS,
  );
}

function buildTrims(size: PortableSize): BufferGeometry {
  const radius = size.width / 2;
  const y = lanternHeights(size);
  const trimAt = (bottom: number) => {
    const outer = bodyRadius(size, bottom) - LANTERN.trimInset;
    return ring(outer, outer - LANTERN.seamInset, bottom, bottom + LANTERN.trimHeight, 0.0007);
  };
  const collarOuter = radius * LANTERN.collarRadius;
  const diffuser = radius * LANTERN.diffuserRadius;
  const capRadius = radius * LANTERN.capRadius;
  const cap = buildLathe(
    filletProfile([
      [diffuser - 0.001, y.capBottom],
      [capRadius, y.capBottom, 0.0016],
      [capRadius, y.capTop, 0.0055],
      [0, y.capTop],
    ]),
    SEGMENTS,
  );
  const boss = buildLathe(roundedDiscProfile(LANTERN.boss.radius, LANTERN.boss.proud + 0.003, 0.0012), 48);
  const pivotY = (y.capBottom + y.capTop) / 2;
  const bosses = [-1, 1].map((side) =>
    boss
      .clone()
      .rotateZ(-side * (Math.PI / 2))
      .translate(side * (capRadius - 0.003), pivotY, 0),
  );
  boss.dispose();
  const keys = [-1, 1].map((side) => {
    const angle = side * LANTERN.keyAzimuth;
    return buildSlab({ shape: { a: LANTERN.keyRadius, b: LANTERN.keyRadius, n: 2 }, thickness: 0.0015, backRadius: 0.0002, frontRadius: 0.0007, frontDome: 0.0002 }, 48)
      .rotateX(-Math.PI / 2)
      .translate(Math.sin(angle) * LANTERN.keyRing, y.capTop - 0.0003, Math.cos(angle) * LANTERN.keyRing);
  });
  return mergeParts([
    trimAt(y.grilleBottom),
    trimAt(y.grilleTop),
    ring(collarOuter, diffuser - 0.001, y.shoulder, y.collarTop, 0.0015),
    cap,
    ...bosses,
    ...keys,
  ]);
}

function buildDiffuser(size: PortableSize): BufferGeometry {
  const radius = size.width / 2;
  const y = lanternHeights(size);
  const base = radius * LANTERN.diffuserRadius;
  const bottom = y.collarTop - 0.002;
  const top = y.capBottom + 0.002;
  const profile: LathePoint[] = [];
  for (let row = 0; row <= DIFFUSER_ROWS; row += 1) {
    const t = row / DIFFUSER_ROWS;
    profile.push([base + radius * LANTERN.diffuserBulge * Math.sin(Math.PI * t), bottom + (top - bottom) * t]);
  }
  const geometry = buildLathe(profile, SEGMENTS);
  // v runs 0..1 from the bottom to the top, so the glow map spans the diffuser whatever its size
  // (u stays in metres for the flutes).
  const uv = geometry.getAttribute("uv");
  let length = 0;
  for (let index = 0; index < uv.count; index += 1) length = Math.max(length, uv.getY(index));
  for (let index = 0; index < uv.count; index += 1) uv.setY(index, uv.getY(index) / length);
  uv.needsUpdate = true;
  return geometry;
}

/** Pointer dot on the dimmer dial, near its rim, turned toward the front right. */
function dialMark(capTop: number): BufferGeometry {
  const { radius, height } = LANTERN.dial;
  const reach = radius - 0.0036;
  return buildLathe(roundedDiscProfile(0.0011, 0.0003, 0.00012), 20).translate(
    Math.sin(DIAL_MARK_AZIMUTH) * reach,
    capTop - 0.0003 + height - DIAL_MARK_SINK,
    Math.cos(DIAL_MARK_AZIMUTH) * reach,
  );
}

/** The Calder mark on the front of the upper body band, sunk by the curvature it spans. */
function brandMark(size: PortableSize): BufferGeometry {
  const y = lanternHeights(size);
  const markY = (y.grilleTop + LANTERN.trimHeight + y.shoulder) / 2 - 0.0015;
  return buildGlyph("mark", MARK_SIZE).translate(0, markY, bodyRadius(size, markY) - 0.0001);
}

export function buildLanternGeometries(size: PortableSize): LanternGeometries {
  return completeSteps(lanternGeometrySteps(size));
}

/**
 * The same build a part or two at a time: it pauses (yields) between them, so the geometry
 * prebuild spreads the lantern over several short tasks (geometry-prebuild.ts) instead of one of
 * up to 190 ms. The parts, the order they are built in and the result are those of
 * buildLanternGeometries, which runs it through.
 */
export function* lanternGeometrySteps(size: PortableSize): Generator<void, LanternGeometries, undefined> {
  const radius = size.width / 2;
  const y = lanternHeights(size);
  const grilleAt = (height: number) => bodyRadius(size, height) - LANTERN.grilleRecess;
  const footRing = radius * 0.78;
  const foot = buildLathe(roundedDiscProfile(0.0075, LANTERN.feet + 0.0003, 0.0022), 32);
  const feet = mergeParts(
    [0, 1, 2, 3].map((index) => {
      const angle = Math.PI / 4 + (index * Math.PI) / 2;
      return foot.clone().translate(Math.sin(angle) * footRing, 0, Math.cos(angle) * footRing);
    }),
  );
  foot.dispose();
  // Keys stand 1.2 mm proud of the cap; the symbols sit on their crowns.
  const glyphTop = y.capTop + 0.0013;
  yield;
  const body = buildBody(size);
  const grille = buildLathe(
    [
      [grilleAt(y.grilleBottom), y.grilleBottom + LANTERN.trimHeight - 0.0006],
      [grilleAt(y.grilleTop), y.grilleTop + 0.0006],
    ],
    SEGMENTS,
  );
  yield;
  const trims = buildTrims(size);
  yield;
  const dial = buildKnob({ radius: LANTERN.dial.radius, height: LANTERN.dial.height, chamfer: 0.0011, ridges: LANTERN.dial.ridges, knurlShare: 0.72, dish: 0.0006 }).translate(0, y.capTop - 0.0003, 0);
  yield;
  const diffuser = buildDiffuser(size);
  yield;
  const symbols: BufferGeometry[] = [];
  for (const [index, name] of (["bluetooth", "play"] as const).entries()) {
    const angle = (index === 0 ? -1 : 1) * LANTERN.keyAzimuth;
    symbols.push(
      buildGlyph(name, 0.0036)
        .rotateX(-Math.PI / 2)
        .translate(Math.sin(angle) * LANTERN.keyRing, glyphTop, Math.cos(angle) * LANTERN.keyRing),
    );
    yield;
  }
  const glyphs = mergeParts([...symbols, dialMark(y.capTop), brandMark(size)]);
  const port = buildLathe(roundedDiscProfile(radius * 0.5, 0.0004, 0.0002), 64).translate(0, LANTERN.feet - 0.0005, 0);
  return { body, grille, trims, dial, diffuser, glyphs, feet, port };
}
