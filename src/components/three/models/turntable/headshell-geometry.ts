import { CatmullRomCurve3, Vector3, type BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { buildRectSlab } from "../../geometry/rect-loft";
import { buildSweep, circleSection } from "../../geometry/sweep";
import { buildKnob } from "../shared/knob-geometry";
import { emptyPartSet, type PartSet } from "./part-sets";

/**
 * Headshell and cartridge in the headshell's frame: origin at the end of the arm tube, +Z along
 * the cartridge (the offset angle is applied by the caller), +X to the outside (away from the
 * platter), heights in the arm's frame (y = 0 on the plinth top). The belt deck's arm has the
 * headshell machined onto the tube; the direct-drive arm takes a detachable headshell on a
 * bayonet plug with a knurled locking collar.
 */
export interface HeadshellSpec {
  detachable: boolean;
  /** Distance from the tube end to the stylus along +Z. */
  stylusZ: number;
  tubeY: number;
  /** Height of the record's playing surface: the parked stylus hangs level with it. */
  recordY: number;
}

const PLATE = { halfWidth: 0.009, thickness: 0.0025, corner: 0.003, edge: 0.0007, overhang: 0.012 } as const;
const CARTRIDGE = { halfWidth: 0.0085, length: 0.026, corner: 0.0016, clearance: 0.0035, frontOverhang: 0.004 } as const;
/** Replaceable stylus housing at the cartridge's front, under a lip of the body. */
const STYLUS_HOUSING = { length: 0.0095, topGap: 0.0016, inset: 0.0004 } as const;
const CANTILEVER_RADIUS = 0.00035;
/** Machined clamp that takes the end of the fixed arm's tube onto its headshell plate. */
const MOUNT = { halfWidth: 0.0049, back: -0.009, front: 0.003, overTube: 0.0042 } as const;
const SCREW = { radius: 0.0016, height: 0.0009, spacing: 0.0127 } as const;
const COLLAR = { radius: 0.0058, length: 0.009, neckRadius: 0.0038, neckLength: 0.007 } as const;
const FINGER_LIFT_RADIUS = 0.0013;
const QUARTER_TURN = Math.PI / 2;

/** Rounded box from `back` to `front` along Z, centred on (x, y). */
function roundedBox(halfWidth: number, halfHeight: number, back: number, front: number, corner: number, edge: number, x = 0, y = 0) {
  return buildRectSlab({ outline: { halfWidth, halfHeight, radius: corner }, back, front, backRadius: edge, frontRadius: edge }).translate(x, y, 0);
}

/** Flat plate lying in the XZ plane, centred on (0, y), from `back` to `front` along Z. */
function plate(back: number, front: number, y: number): BufferGeometry {
  const half = (front - back) / 2;
  const slab = buildRectSlab({
    outline: { halfWidth: PLATE.halfWidth, halfHeight: half, radius: PLATE.corner },
    back: -PLATE.thickness / 2,
    front: PLATE.thickness / 2,
    backRadius: PLATE.edge,
    frontRadius: PLATE.edge,
  });
  // Outline in XY with the thickness along Z → thickness along Y, length along Z.
  return slab.rotateX(-QUARTER_TURN).translate(0, y, back + half);
}

/** Finger lift: a wire leaving the plate's outer front corner, sweeping out and curling up. */
function fingerLift(z: number, y: number): BufferGeometry {
  const points = [
    [PLATE.halfWidth - 0.002, 0, 0],
    [PLATE.halfWidth + 0.005, 0.0008, 0.0025],
    [PLATE.halfWidth + 0.014, 0.0036, 0.0045],
    [PLATE.halfWidth + 0.02, 0.0086, 0.005],
  ].map(([px, py, pz]) => new Vector3(px, y + py, z + pz));
  const path = new CatmullRomCurve3(points, false, "centripetal");
  return buildSweep({ path, section: circleSection(FINGER_LIFT_RADIUS, 10), segments: 40, caps: true });
}

/** Knurled locking collar and the plug's neck of a detachable headshell. */
function detachablePlug(set: PartSet, tubeY: number) {
  const collar = buildKnob({ radius: COLLAR.radius, height: COLLAR.length, chamfer: 0.0007, ridges: 36, ridgeDepth: 0.0003 });
  set.accent.push(collar.rotateX(QUARTER_TURN).translate(0, tubeY, 0));
  const neck = buildLathe(roundedDiscProfile(COLLAR.neckRadius, COLLAR.neckLength, 0.0008), 32);
  set.accent.push(neck.rotateX(QUARTER_TURN).translate(0, tubeY, COLLAR.length - 0.001));
}

/** Black cartridge body under the plate with its stylus housing (detail colour) plugged into the front. */
function cartridge(set: PartSet, spec: HeadshellSpec, plateBottom: number) {
  const bottom = spec.recordY + CARTRIDGE.clearance;
  const front = spec.stylusZ + CARTRIDGE.frontOverhang;
  const back = front - CARTRIDGE.length;
  const housingBack = front - STYLUS_HOUSING.length;
  const halfHeight = (plateBottom - bottom) / 2;
  set.black.push(roundedBox(CARTRIDGE.halfWidth, halfHeight, back, housingBack + 0.001, CARTRIDGE.corner, 0.0008, 0, bottom + halfHeight));
  // The body's lip over the housing, so the housing reads as a part plugged in beneath it.
  set.black.push(roundedBox(CARTRIDGE.halfWidth, STYLUS_HOUSING.topGap / 2, housingBack, front - 0.0012, 0.0006, 0.0005, 0, plateBottom - STYLUS_HOUSING.topGap / 2));
  const housingTop = plateBottom - STYLUS_HOUSING.topGap;
  const housingHalfWidth = CARTRIDGE.halfWidth - STYLUS_HOUSING.inset;
  set.detail.push(roundedBox(housingHalfWidth, (housingTop - bottom) / 2, housingBack, front, CARTRIDGE.corner, 0.0009, 0, (housingTop + bottom) / 2));
  // Cantilever from under the housing, down and back to the stylus tip.
  const start = new Vector3(0, bottom + 0.0006, spec.stylusZ + 0.003);
  const tip = new Vector3(0, spec.recordY + 0.0004, spec.stylusZ);
  const cantilever = buildSweep({ path: new CatmullRomCurve3([start, tip]), section: circleSection(CANTILEVER_RADIUS, 8), segments: 4, caps: true });
  set.steel.push(cantilever);
}

export function buildHeadshell(spec: HeadshellSpec): PartSet {
  const set = emptyPartSet();
  const plateTop = spec.tubeY - (spec.detachable ? 0.0016 : 0.0012);
  const plateY = plateTop - PLATE.thickness / 2;
  const plateBack = spec.detachable ? COLLAR.length + 0.002 : -0.006;
  const plateFront = spec.stylusZ + PLATE.overhang;
  set.accent.push(plate(plateBack, plateFront, plateY));
  set.accent.push(fingerLift(plateFront - 0.006, plateY));
  if (spec.detachable) detachablePlug(set, spec.tubeY);
  else {
    const top = spec.tubeY + MOUNT.overTube;
    const bottom = plateTop - 0.0004;
    set.accent.push(roundedBox(MOUNT.halfWidth, (top - bottom) / 2, MOUNT.back, MOUNT.front, 0.002, 0.0012, 0, (top + bottom) / 2));
  }
  // Two mounting screws through the headshell's slots, half an inch apart.
  const screw = buildLathe(roundedDiscProfile(SCREW.radius, SCREW.height, SCREW.height * 0.8), 20);
  const screwZ = spec.stylusZ - 0.009;
  for (const offset of [-SCREW.spacing / 2, SCREW.spacing / 2]) set.steel.push(screw.clone().translate(0, plateTop - 0.0002, screwZ + offset));
  screw.dispose();
  cartridge(set, spec, plateY - PLATE.thickness / 2);
  return set;
}
