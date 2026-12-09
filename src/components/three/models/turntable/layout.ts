import { plausibleDimensions } from "../dimensions";
import type { ModelDimensions } from "../types";
import {
  BEARING_CAP,
  DRIVE_SPECS,
  LID_SPEC,
  PLINTH_SPECS,
  RECORD_SPEC,
  TURNTABLE_DEFAULT_DIMENSIONS,
  type DriveSpec,
  type PlinthSpec,
  type TurntableParams,
} from "./specs";

/**
 * Turntable layout: every size and height of the deck, from the family params and the catalog
 * dimensions (width × depth × height, metres).
 *
 * Axes: +Y up, +X to the right, +Z towards the front. The plinth is centred on the origin and its
 * feet stand on the ground (y = 0). The platter sits left of centre and the tonearm pivots behind
 * it on the right, the way every deck is laid out for a right-handed cue.
 */
export interface ArmLayout {
  /** Pivot position on the plinth top (x, z). */
  pivotX: number;
  pivotZ: number;
  /** Rotation about +Y that turns the arm's local +Z (pivot to stylus) to the parked position. */
  yaw: number;
  /** Height of the tube's axis above the plinth top. */
  tubeY: number;
  /** Height of the record's playing surface above the plinth top (where the stylus would touch). */
  recordY: number;
  effectiveLength: number;
  offsetAngle: number;
  counterweightRadius: number;
}

export interface TurntableLayout {
  params: TurntableParams;
  plinth: PlinthSpec;
  drive: DriveSpec;
  width: number;
  depth: number;
  plinthBottom: number;
  plinthTop: number;
  platter: { x: number; z: number; radius: number; bottom: number; top: number };
  matTop: number;
  recordTop: number;
  arm: ArmLayout;
  feet: ReadonlyArray<readonly [number, number]>;
  /** Outer height of the lid above the plinth top, or null without a dust cover. */
  lidHeight: number | null;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/** Parks the arm: turns it from the spindle direction until the stylus is `restRadius` from the spindle. */
function restYaw(pivot: readonly [number, number], spindle: readonly [number, number], drive: DriveSpec): number {
  const dx = spindle[0] - pivot[0];
  const dz = spindle[1] - pivot[1];
  const distance = Math.hypot(dx, dz);
  const length = drive.effectiveLength;
  const cos = (length ** 2 + distance ** 2 - drive.restRadius ** 2) / (2 * length * distance);
  return Math.atan2(dx, dz) + Math.acos(clamp(cos, -1, 1));
}

export function computeTurntableLayout(params: TurntableParams, dimensions?: ModelDimensions | null): TurntableLayout {
  const plinth = PLINTH_SPECS[params.plinth];
  const drive = DRIVE_SPECS[params.drive];
  const [width, depth, height] = plausibleDimensions(dimensions, TURNTABLE_DEFAULT_DIMENSIONS[params.plinth]);

  // Everything above the plinth top, measured from it.
  const platterBottom = drive.platterGap;
  const platterTop = platterBottom + drive.platterThickness;
  const matTop = platterTop + drive.matThickness;
  const recordTop = matTop + RECORD_SPEC.thickness;
  const tubeY = recordTop + drive.armHeight;
  const armTop = Math.max(tubeY + BEARING_CAP, tubeY + drive.counterweightRadius);
  const lidHeight = params.dustCover ? Math.max(LID_SPEC.height, armTop + LID_SPEC.clearance + LID_SPEC.wall) : null;
  const plinthThickness = clamp(height - plinth.footHeight - (lidHeight ?? armTop), plinth.minThickness, plinth.maxThickness);

  const plinthBottom = plinth.footHeight;
  const plinthTop = plinthBottom + plinthThickness;
  const platterX = -width / 2 + drive.platterMargin + drive.platterRadius;
  const pivot = [platterX + drive.pivot[0], drive.pivot[1]] as const;
  const [insetX, insetZ] = plinth.footInset;
  const footX = width / 2 - insetX;
  const footZ = depth / 2 - insetZ;

  return {
    params,
    plinth,
    drive,
    width,
    depth,
    plinthBottom,
    plinthTop,
    platter: { x: platterX, z: 0, radius: drive.platterRadius, bottom: plinthTop + platterBottom, top: plinthTop + platterTop },
    matTop: plinthTop + matTop,
    recordTop: plinthTop + recordTop,
    arm: {
      pivotX: pivot[0],
      pivotZ: pivot[1],
      yaw: restYaw(pivot, [platterX, 0], drive),
      tubeY,
      recordY: recordTop,
      effectiveLength: drive.effectiveLength,
      offsetAngle: drive.offsetAngle,
      counterweightRadius: drive.counterweightRadius,
    },
    feet: [
      [-footX, -footZ],
      [footX, -footZ],
      [-footX, footZ],
      [footX, footZ],
    ],
    lidHeight,
  };
}

/** Stable identity of a layout, for memoising geometry. */
export function turntableLayoutKey(layout: TurntableLayout): string {
  const { params, width, depth, plinthTop } = layout;
  return [params.plinth, params.drive, params.dustCover, params.record, width, depth, plinthTop].map(String).join(":");
}

/** World position of a point given in the arm's local frame (x outward, z towards the stylus). */
export function armToWorld(arm: ArmLayout, plinthTop: number, x: number, y: number, z: number): [number, number, number] {
  const cos = Math.cos(arm.yaw);
  const sin = Math.sin(arm.yaw);
  return [arm.pivotX + x * cos + z * sin, plinthTop + y, arm.pivotZ - x * sin + z * cos];
}
