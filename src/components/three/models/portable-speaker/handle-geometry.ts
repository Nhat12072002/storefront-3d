import { CatmullRomCurve3, Vector3, type BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { mergeParts } from "../../geometry/parts";
import { buildSweep, superellipseSection } from "../../geometry/sweep";

/**
 * Leather carry handle: a stiff vegetable-tanned strap standing up in an arch over the speaker,
 * in the X-Y plane. Each end finishes in a round tab that turns on a pivot boss, held by a steel
 * rivet; the strap's outer face is stitched along both edges.
 */
export interface HandleSpec {
  /** |x| of the strap's centre line at the pivots, and the pivots' height. */
  halfSpan: number;
  pivotY: number;
  /** Height of the strap's outer face at the crown. */
  top: number;
  width: number;
  thickness: number;
  /** Arch exponent: 2 = half ellipse, larger = squarer shoulders. */
  exponent: number;
}

const ARCH_SAMPLES = 96;
const SWEEP_SEGMENTS = 200;
const Z_AXIS = new Vector3(0, 0, 1);
const RIVET: LathePoint[] = [
  [0, 0],
  [0.0034, 0],
  [0.0034, 0.0004],
  [0.003, 0.0011],
  [0.0019, 0.0016],
  [0, 0.0018],
];
/** Stitch rows run this far in from the strap's edges and stop short of the tabs. */
const STITCH_INSET = 0.0021;
export const HANDLE_STITCH_RANGE: readonly [number, number] = [0.05, 0.95];

/** Centre line of the arch pushed outward by `offset` (outer face: thickness / 2), at depth `z`. */
export function archCurve(spec: HandleSpec, offset = 0, z = 0): CatmullRomCurve3 {
  const rise = spec.top - spec.thickness / 2 - spec.pivotY;
  const power = 2 / spec.exponent;
  const points: Vector3[] = [];
  for (let index = 0; index <= ARCH_SAMPLES; index += 1) {
    const angle = -Math.PI / 2 + (Math.PI * index) / ARCH_SAMPLES;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    points.push(new Vector3((spec.halfSpan + offset) * Math.sign(sin) * Math.abs(sin) ** power, spec.pivotY + (rise + offset) * Math.abs(cos) ** power, z));
  }
  return new CatmullRomCurve3(points, false, "centripetal");
}

/** Arch and both end tabs, one leather mesh. */
export function buildHandle(spec: HandleSpec): BufferGeometry {
  const arch = buildSweep({
    path: archCurve(spec),
    section: superellipseSection(spec.thickness, spec.width, 3.6, 32),
    segments: SWEEP_SEGMENTS,
    binormal: Z_AXIS,
    caps: true,
  });
  const tab = buildLathe(roundedDiscProfile(spec.width / 2, spec.thickness, spec.thickness * 0.35), 48);
  const tabs = [-1, 1].map((side) =>
    tab
      .clone()
      .rotateZ(-side * (Math.PI / 2))
      .translate(side * (spec.halfSpan - spec.thickness / 2), spec.pivotY, 0),
  );
  tab.dispose();
  return mergeParts([arch, ...tabs]);
}

/** Domed steel rivets on the outer faces of the tabs. */
export function buildRivets(spec: HandleSpec): BufferGeometry {
  const rivet = buildLathe(RIVET, 32);
  const parts = [-1, 1].map((side) =>
    rivet
      .clone()
      .rotateZ(-side * (Math.PI / 2))
      .translate(side * (spec.halfSpan + spec.thickness / 2 - 0.0002), spec.pivotY, 0),
  );
  rivet.dispose();
  return mergeParts(parts);
}

/** Stitch rows along both edges of the outer face. */
export function handleStitchCurves(spec: HandleSpec): CatmullRomCurve3[] {
  const z = spec.width / 2 - STITCH_INSET;
  const offset = spec.thickness / 2 - 0.00012;
  return [-z, z].map((rowZ) => archCurve(spec, offset, rowZ));
}
