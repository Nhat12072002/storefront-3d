import { LineCurve3, Matrix4, TorusGeometry, Vector3, type BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { buildSweep, circleSection, superellipseSection, type Section } from "../../geometry/sweep";
import { completeSteps } from "../shared/geometry-prebuild";
import { buildKnob } from "../shared/knob-geometry";
import { computeArmPath, HEADSHELL_REACH, tubeShareAtZ, type ArmPath } from "./arm-path";
import { buildHeadshell } from "./headshell-geometry";
import type { ArmLayout } from "./layout";
import { addTransformed, emptyPartSet, type PartSet } from "./part-sets";

/**
 * Tonearm assembly in the arm's frame (see arm-path.ts): base, bearing, tube, counterweight,
 * headshell with cartridge, arm rest, cue lift and anti-skate dial. The arm is parked on its rest.
 * Parts are collected per material and merged by the caller.
 */
const UP = new Vector3(0, 1, 0);
const QUARTER_TURN = Math.PI / 2;
const TUBE = { radius: 0.0046, tipShare: 0.78, stubShare: 0.92 } as const;
const S_TUBE_RADIUS = 0.0042;
const BASE = { fixed: { radius: 0.026, height: 0.004 }, detachable: { radius: 0.042, height: 0.003 } } as const;
const HOUSING = { fixed: 0.0115, detachable: 0.0165 } as const;
const HEIGHT_RING = { radius: 0.031, height: 0.011 } as const;
const COUNTERWEIGHT = { front: 0.019, length: 0.03, dialLength: 0.005, decoupler: 0.003 } as const;
const REST = { share: 0.8, postRadius: 0.0032, footRadius: 0.0068, cradleRadius: 0.0058, cradleTube: 0.0011 } as const;
const CUE = { x: 0.031, z: 0.026, radius: 0.0042, bar: 0.0016, inner: -0.012, drop: 0.0085, lever: 0.02 } as const;
const ANTI_SKATE = { fixed: [-0.03, -0.018], detachable: [-0.034, -0.04], radius: 0.0068, height: 0.0072 } as const;

function lathe(profile: LathePoint[], segments = 48): BufferGeometry {
  return buildLathe(profile, segments);
}

/** Lathe turned onto the arm's −Z axis (counterweight parts); its profile starts at `front` behind the pivot. */
function alongTube(profile: LathePoint[], front: number, y: number): BufferGeometry {
  return lathe(profile, 56).rotateX(-QUARTER_TURN).translate(0, y, -front);
}

function straight(from: Vector3, to: Vector3, section: Section, segments = 8): BufferGeometry {
  return buildSweep({ path: new LineCurve3(from, to), section, segments, binormal: UP, caps: true });
}

function bearing(set: PartSet, arm: ArmLayout, detachable: boolean) {
  const base = detachable ? BASE.detachable : BASE.fixed;
  set.accent.push(lathe(roundedDiscProfile(base.radius, base.height, 0.0008), 72));
  const housing = detachable ? HOUSING.detachable : HOUSING.fixed;
  const top = arm.tubeY + (detachable ? 0.006 : 0.007);
  const bottom = detachable ? base.height + HEIGHT_RING.height : base.height;
  if (detachable) {
    const ring = buildKnob({ radius: HEIGHT_RING.radius, height: HEIGHT_RING.height, chamfer: 0.0012, ridges: 90, ridgeDepth: 0.0003, knurlShare: 0.62 });
    set.accent.push(ring.translate(0, base.height, 0));
  }
  set.accent.push(
    lathe([[0, bottom], [housing, bottom], [housing, top - housing * 0.5], [housing * 0.82, top - housing * 0.12], [housing * 0.5, top], [0, top]], 64),
  );
  // A dark cap over the vertical bearing.
  set.black.push(lathe(roundedDiscProfile(housing * 0.5, 0.0012, 0.0005), 40).translate(0, top - 0.0004, 0));
}

function tube(set: PartSet, armPath: ArmPath, detachable: boolean) {
  const { pivotShare } = armPath;
  const scaleAt = (t: number): readonly [number, number] => {
    if (detachable) return [1, 1];
    // Fixed arm: a slim counterweight stub, then the tube tapering from the bearing to the headshell.
    const scale = t < pivotShare ? TUBE.stubShare : 1 + (TUBE.tipShare - 1) * ((t - pivotShare) / (1 - pivotShare));
    return [scale, scale];
  };
  const radius = detachable ? S_TUBE_RADIUS : TUBE.radius;
  const length = armPath.path.getLength();
  set.accent.push(
    buildSweep({ path: armPath.path, section: circleSection(radius, 20), segments: Math.ceil(length / 0.002), binormal: UP, caps: true, scaleAt }),
  );
}

function counterweight(set: PartSet, arm: ArmLayout, detachable: boolean) {
  const radius = arm.counterweightRadius;
  const { front, length, dialLength, decoupler } = COUNTERWEIGHT;
  const weight: LathePoint[] = [
    [0, 0],
    [radius - 0.0015, 0],
    [radius, 0.0015],
    [radius, length - 0.0015],
    [radius - 0.0015, length],
    [0, length],
  ];
  if (detachable) {
    // Black weight behind a knurled tracking-force dial.
    const dial = buildKnob({ radius: radius + 0.0003, height: dialLength, chamfer: 0.0006, ridges: 60, ridgeDepth: 0.0002 });
    set.accent.push(dial.rotateX(-QUARTER_TURN).translate(0, arm.tubeY, -front));
    set.black.push(alongTube(weight, front + dialLength, arm.tubeY));
    return;
  }
  // Turned weight on a rubber decoupling ring, with a dark end cap over the stub.
  set.rubber.push(alongTube(roundedDiscProfile(radius * 0.72, decoupler, 0.001), front, arm.tubeY));
  set.accent.push(alongTube(weight, front + decoupler, arm.tubeY));
  set.black.push(alongTube(roundedDiscProfile(TUBE.radius + 0.0004, 0.0025, 0.0008), front + decoupler + length, arm.tubeY));
}

function armRest(set: PartSet, armPath: ArmPath, arm: ArmLayout, detachable: boolean) {
  const share = tubeShareAtZ(armPath.path, armPath.end.z * REST.share);
  const point = armPath.path.getPointAt(share);
  const tubeRadius = detachable ? S_TUBE_RADIUS : TUBE.radius * 0.86;
  const centerY = arm.tubeY - tubeRadius + REST.cradleRadius - REST.cradleTube;
  const postTop = centerY - REST.cradleRadius;
  const post: LathePoint[] = [[0, 0], [REST.footRadius, 0], [REST.footRadius, 0.0018], [REST.postRadius, 0.003], [REST.postRadius, postTop], [0, postTop]];
  set.accent.push(lathe(post).translate(point.x, 0, point.z));
  // Half-ring cradle under the tube, square to it, opening upwards.
  const tangent = armPath.path.getTangentAt(share);
  const cradle = new TorusGeometry(REST.cradleRadius, REST.cradleTube, 10, 24, Math.PI).rotateZ(Math.PI);
  set.accent.push(cradle.applyMatrix4(new Matrix4().makeRotationY(Math.atan2(tangent.x, tangent.z)).setPosition(point.x, centerY, point.z)));
  set.rubber.push(lathe(roundedDiscProfile(REST.postRadius * 1.15, 0.0012, 0.0005), 24).translate(point.x, postTop - 0.0004, point.z));
}

function cueLift(set: PartSet, arm: ArmLayout) {
  const barY = arm.tubeY - CUE.drop;
  const pillar: LathePoint[] = [
    [0, 0],
    [CUE.radius * 1.9, 0],
    [CUE.radius * 1.9, 0.0025],
    [CUE.radius, 0.0042],
    [CUE.radius, barY + 0.003],
    [CUE.radius * 0.6, barY + 0.0042],
    [0, barY + 0.0042],
  ];
  set.accent.push(lathe(pillar).translate(CUE.x, 0, CUE.z));
  // Lift bar reaching under the tube, and the lever paddle pointing outwards and back.
  set.black.push(straight(new Vector3(CUE.x, barY, CUE.z), new Vector3(CUE.inner, barY, CUE.z), circleSection(CUE.bar, 12)));
  const leverFrom = new Vector3(CUE.x, barY - 0.004, CUE.z);
  const leverTo = new Vector3(CUE.x + CUE.lever, barY, CUE.z - CUE.lever * 0.6);
  set.accent.push(straight(leverFrom, leverTo, superellipseSection(0.0058, 0.0019, 3, 16), 6));
}

function antiSkate(set: PartSet, detachable: boolean) {
  const [x, z] = detachable ? ANTI_SKATE.detachable : ANTI_SKATE.fixed;
  const dial = buildKnob({ radius: ANTI_SKATE.radius, height: ANTI_SKATE.height, chamfer: 0.0006, ridges: 30, ridgeDepth: 0.00022, dish: 0.0004 });
  set.accent.push(dial.translate(x, 0, z));
}

/** The whole arm in its frame; `detachable` selects the S-shaped arm with a detachable headshell. */
export function buildTonearm(arm: ArmLayout, detachable: boolean): { parts: PartSet; armPath: ArmPath } {
  return completeSteps(tonearmSteps(arm, detachable));
}

/**
 * The same build a few sub-assemblies at a time: it pauses (yields) between them, so the geometry
 * prebuild spreads the arm over several short tasks (geometry-prebuild.ts) instead of one of up to
 * 70 ms. The parts, their order and the result are those of buildTonearm, which runs it through.
 */
export function* tonearmSteps(arm: ArmLayout, detachable: boolean): Generator<void, { parts: PartSet; armPath: ArmPath }, undefined> {
  const set = emptyPartSet();
  const armPath = computeArmPath(arm, detachable);
  bearing(set, arm, detachable);
  yield;
  tube(set, armPath, detachable);
  yield;
  counterweight(set, arm, detachable);
  armRest(set, armPath, arm, detachable);
  yield;
  cueLift(set, arm);
  antiSkate(set, detachable);
  yield;
  const headshell = buildHeadshell({
    detachable,
    stylusZ: detachable ? HEADSHELL_REACH.detachable : HEADSHELL_REACH.fixed,
    tubeY: arm.tubeY,
    recordY: arm.recordY,
  });
  const frame = new Matrix4().makeRotationY(armPath.headshellYaw).setPosition(armPath.end.x, 0, armPath.end.z);
  addTransformed(set, headshell, frame);
  return { parts: set, armPath };
}
