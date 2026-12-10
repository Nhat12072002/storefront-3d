import { CubicBezierCurve3, CurvePath, LineCurve3, Vector3 } from "three";

import type { ArmLayout } from "./layout";

/**
 * Centre line of the arm tube in the arm's frame: origin at the pivot on the plinth top, +Z from
 * the pivot towards the stylus, +X to the outside (away from the platter), tube axis at `tubeY`.
 *
 * The tube runs from the end of the counterweight stub, through the bearing, to the headshell. Its
 * end and direction come from the cartridge geometry: the headshell holds the cartridge at the
 * offset angle (turned inwards) with the stylus on the pivot-to-stylus line, so the tube has to
 * end a little outside that line.
 * - straight (belt deck): one straight tube, angled outwards from the pivot to the headshell;
 * - S-shaped (direct deck): starts straight through the bearing, swings in, out and back in, and
 *   meets the headshell already turned to the offset angle.
 */
export interface ArmPath {
  path: CurvePath<Vector3>;
  /** Where the tube ends (the headshell's origin) and the cartridge direction there. */
  end: Vector3;
  /** Rotation about +Y of the headshell frame (negative: turned inwards). */
  headshellYaw: number;
  /** Arc length share of the path where the bearing (pivot) sits. */
  pivotShare: number;
}

/** How far behind the pivot the counterweight stub reaches. */
export const STUB_LENGTH = 0.054;
/** Distance from the tube end to the stylus along the cartridge, per headshell type. */
export const HEADSHELL_REACH = { fixed: 0.042, detachable: 0.046 } as const;
/** Bearing housing radius: the S-tube runs straight until it is clear of it. */
const S_STRAIGHT_RUN = 0.022;
const S_SWING = { middle: [0.004, 0.106] as const, middleTangent: [0.26, 1] as const, handle: 0.034, endHandle: 0.03 } as const;

export function computeArmPath(arm: ArmLayout, detachable: boolean): ArmPath {
  const reach = detachable ? HEADSHELL_REACH.detachable : HEADSHELL_REACH.fixed;
  const inward = new Vector3(-Math.sin(arm.offsetAngle), 0, Math.cos(arm.offsetAngle));
  const y = arm.tubeY;
  const end = new Vector3(0, y, arm.effectiveLength).addScaledVector(inward, -reach);
  const stubEnd = new Vector3(0, y, -STUB_LENGTH);
  const pivot = new Vector3(0, y, 0);
  const path = new CurvePath<Vector3>();
  if (!detachable) {
    path.add(new LineCurve3(stubEnd, pivot));
    path.add(new LineCurve3(pivot, end));
  } else {
    const straight = new Vector3(0, y, S_STRAIGHT_RUN);
    const middle = new Vector3(S_SWING.middle[0], y, S_SWING.middle[1]);
    const middleTangent = new Vector3(S_SWING.middleTangent[0], 0, S_SWING.middleTangent[1]).normalize();
    path.add(new LineCurve3(stubEnd, straight));
    path.add(
      new CubicBezierCurve3(
        straight,
        straight.clone().add(new Vector3(0, 0, S_SWING.handle)),
        middle.clone().addScaledVector(middleTangent, -S_SWING.handle),
        middle,
      ),
    );
    path.add(new CubicBezierCurve3(middle, middle.clone().addScaledVector(middleTangent, S_SWING.endHandle), end.clone().addScaledVector(inward, -S_SWING.endHandle), end));
  }
  return {
    path,
    end,
    headshellYaw: -arm.offsetAngle,
    pivotShare: STUB_LENGTH / path.getLength(),
  };
}

/** Arc-length share of the tube's centre line where it first crosses the given z (from the stub end). */
export function tubeShareAtZ(path: CurvePath<Vector3>, z: number, samples = 200): number {
  for (let index = 0; index <= samples; index += 1) {
    if (path.getPointAt(index / samples).z >= z) return index / samples;
  }
  return 1;
}
