import { CatmullRomCurve3, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { buildLoft, type LoftRow } from "../../geometry/loft";
import { buildSlab } from "../../geometry/rounded-slab";
import { buildSweep, superellipseSection } from "../../geometry/sweep";
import type { BudStyle } from "./layout";

/**
 * Geometry of one earbud (the right one; the left is its mirror image), in metres.
 *
 * Bud frame: origin at the centre of the head, the nozzle and ear tip point to -X (into the ear),
 * the touch surface faces +X, up is +Y. Stems hang down -Y; ear hooks rise along +Y and curl
 * back over the ear toward -Z.
 */
export interface BudGeometries {
  /** Shell in the body colour. */
  shell: BufferGeometry;
  /** Silicone ear tip. */
  tip: BufferGeometry;
  /** Dark bore of the ear tip. */
  bore: BufferGeometry;
  /** Accent part: the stem's end cap or the touch pad. */
  trim: BufferGeometry;
  /** Microphone opening. */
  mic: BufferGeometry;
  /** Silicone ear hook (sport style only). */
  hook: BufferGeometry | null;
}

const QUARTER = Math.PI / 2;

/** A lathe (built around +Y) turned so its axis runs along -X, starting at `startX`. */
function nozzleLathe(profile: readonly LathePoint[], segments: number, startX: number): BufferGeometry {
  return buildLathe(profile, segments).rotateZ(QUARTER).translate(startX, 0, 0);
}

const TIP_PROFILE: LathePoint[] = [
  [0.0034, 0],
  [0.0043, 0.0005],
  [0.0055, 0.002],
  [0.006, 0.0039],
  [0.0057, 0.0058],
  [0.0047, 0.0073],
  [0.0032, 0.008],
  [0.0025, 0.0078],
  [0.0023, 0.0071],
];
const BORE_PROFILE: LathePoint[] = [
  [0.0024, 0.0074],
  [0.0023, 0.0052],
  [0, 0.0052],
];

function tipParts(baseX: number) {
  return {
    tip: nozzleLathe(TIP_PROFILE, 56, baseX),
    bore: nozzleLathe(BORE_PROFILE, 32, baseX),
  };
}

// ───────────────────────────── Stem style ─────────────────────────────

/** Head of a stem bud, from the touch surface (0) to the nozzle end. */
const STEM_HEAD: LathePoint[] = [
  [0, 0],
  [0.0038, 0.0001],
  [0.0062, 0.0008],
  [0.008, 0.0024],
  [0.009, 0.0046],
  [0.0093, 0.0068],
  [0.009, 0.0092],
  [0.008, 0.0117],
  [0.0064, 0.0137],
  [0.0048, 0.015],
  [0.004, 0.0158],
  [0.0037, 0.0176],
  [0, 0.0176],
];
const STEM_BODY: LathePoint[] = [
  [0, -0.0201],
  [0.003, -0.0201],
  [0.0031, -0.012],
  [0.0033, -0.006],
  [0.0036, -0.002],
  [0.0036, 0.001],
  [0, 0.001],
];
const STEM_CAP: LathePoint[] = [
  [0, -0.0225],
  [0.0022, -0.0224],
  [0.0029, -0.0217],
  [0.003, -0.02],
  [0, -0.02],
];
const STEM_HEAD_OFFSET = 0.0072;
const STEM_X = 0.0026;

function stemBud(): BudGeometries {
  const head = buildLathe(STEM_HEAD, 72).rotateZ(QUARTER).translate(STEM_HEAD_OFFSET, 0, 0).scale(1, 1.06, 0.9);
  const stem = buildLathe(STEM_BODY, 40).scale(1, 1, 0.86).translate(STEM_X, 0, 0);
  const shell = mergeShell([head, stem]);
  const tip = tipParts(STEM_HEAD_OFFSET - 0.0158);
  return {
    shell,
    ...tip,
    trim: buildLathe(STEM_CAP, 40).scale(1, 1, 0.86).translate(STEM_X, 0, 0),
    mic: buildLathe(roundedDiscProfile(0.0011, 0.0005, 0.0002), 24).rotateZ(-QUARTER).translate(STEM_HEAD_OFFSET - 0.0004, 0.0038, 0),
    hook: null,
  };
}

// ───────────────────────────── Bean and sport bodies ─────────────────────────────

interface BeanSpec {
  /** Length along the long (vertical) axis. */
  length: number;
  /** Half thickness (touch surface to inner side) and half width at the middle. */
  thickness: number;
  width: number;
  /** How far the middle bows out toward the touch surface. */
  bend: number;
}

const BEAN: BeanSpec = { length: 0.025, thickness: 0.0068, width: 0.0086, bend: 0.0026 };
const SPORT: BeanSpec = { length: 0.024, thickness: 0.0076, width: 0.0096, bend: 0.002 };
const BEAN_RINGS = 28;
const PROFILE_EXPONENT = 2.6;

/** Kidney-shaped shell: a capsule loft along +Y, bowed so the inner side is concave. */
function beanShell(spec: BeanSpec): BufferGeometry {
  const half = spec.length / 2;
  const rows: LoftRow[] = [];
  for (let ring = 0; ring <= BEAN_RINGS; ring += 1) {
    const angle = (ring / BEAN_RINGS) * Math.PI;
    const t = -Math.cos(angle);
    const size = Math.abs(Math.sin(angle)) ** (2 / PROFILE_EXPONENT);
    rows.push({ shape: { a: spec.thickness * size, b: spec.width * size, n: 2.3 }, w: half * Math.sign(t) * Math.abs(t) ** (2 / PROFILE_EXPONENT) });
  }
  // Loft space (x = thickness, y = width, w = length) → bud frame (x, w, -y), then bowed.
  return buildLoft(rows, {
    segments: 72,
    deform: (x, y, w) => {
      const t = w / half;
      return [x + spec.bend * (1 - t * t), w, -y];
    },
  });
}

function touchPad(spec: BeanSpec): BufferGeometry {
  const pad = buildSlab({ shape: { a: spec.width * 0.46, b: spec.length * 0.2, n: 2.2 }, thickness: 0.0007, backRadius: 0.0002, frontRadius: 0.0003, frontDome: 0.0005 }, 48);
  // Slab faces +Z; turn it to face +X and sit it on the touch surface (slightly sunk into it).
  return pad.rotateY(QUARTER).translate(spec.thickness + spec.bend - 0.00045, 0, 0);
}

const NOZZLE: LathePoint[] = [
  [0, 0],
  [0.0046, 0],
  [0.0044, 0.003],
  [0.0039, 0.0055],
  [0.0037, 0.0062],
  [0, 0.0062],
];

function beanLikeBud(spec: BeanSpec, hook: BufferGeometry | null): BudGeometries {
  // The nozzle leaves the concave inner side a little below the middle (its base sits inside the shell).
  const nozzleStart = -spec.thickness + spec.bend + 0.0022;
  const nozzle = nozzleLathe(NOZZLE, 40, nozzleStart).translate(0, -0.0012, 0);
  const shell = mergeShell([beanShell(spec), nozzle]);
  const tip = tipParts(nozzleStart - 0.0046);
  return {
    shell,
    tip: tip.tip.translate(0, -0.0012, 0),
    bore: tip.bore.translate(0, -0.0012, 0),
    trim: touchPad(spec),
    mic: buildLathe(roundedDiscProfile(0.0008, 0.0004, 0.0002), 20).translate(spec.thickness * 0.2, spec.length / 2 - 0.0004, 0),
    hook,
  };
}

/** Ear hook: rises from the top of the body, curls back over the ear and down behind it. */
function earHook(spec: BeanSpec): BufferGeometry {
  const x = spec.thickness * 0.45;
  const points = [
    [0.0084, 0.0012],
    [0.016, 0.0018],
    [0.025, -0.001],
    [0.031, -0.0085],
    [0.0322, -0.0185],
    [0.0272, -0.0268],
    [0.0172, -0.0305],
    [0.0052, -0.0302],
    [-0.0046, -0.0276],
  ].map(([y, z]) => new Vector3(x, y, z));
  const path = new CatmullRomCurve3(points, false, "centripetal");
  return buildSweep({
    path,
    section: superellipseSection(0.0034, 0.0024, 2.4, 20),
    segments: 120,
    binormal: new Vector3(1, 0, 0),
    caps: true,
    scaleAt: (t) => {
      const taper = t > 0.8 ? 1 - (t - 0.8) * 1.1 : 1;
      return [taper, taper];
    },
  });
}

/** Joins overlapping parts of one material into a single geometry (one draw call). */
function mergeShell(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  merged.computeBoundingSphere();
  return merged;
}

export function buildBudGeometries(style: BudStyle): BudGeometries {
  if (style === "stem") return stemBud();
  if (style === "bean") return beanLikeBud(BEAN, null);
  return beanLikeBud(SPORT, earHook(SPORT));
}
