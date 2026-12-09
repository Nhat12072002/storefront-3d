import { Vector3, type BufferGeometry } from "three";

import { mergeParts } from "../../geometry/parts";
import { buildHookHardware } from "./hook-hardware";
import { HOOK, type HookLayout } from "./hook-layout";
import { buildStrip, type StripSpec, type StripUvMode } from "./strip-geometry";

export interface HookGeometries {
  /** Clamp plate, its screw boss and the swivel arm: one finish. */
  frame: BufferGeometry;
  /** Silicone sleeve round the hook's floor. */
  liner: BufferGeometry;
  /** Thumb wheel, pressure pad and pivot washer. */
  fittings: BufferGeometry;
  /** Clamp screw and pivot bolt. */
  steel: BufferGeometry;
  /** Pads that touch the desk: under the top jaw and on the pressure pad. */
  rubber: BufferGeometry;
}

/** Round-over at the free ends of the arm and its prongs. */
const ARM_EASE = 0.0012;
const LINER_END = 0.0016;
const LINER_CORNER = 0.0025;
/** The rubber pad starts just past the top bend and sinks this much into the plate. */
const JAW_PAD_START = 0.002;
const JAW_PAD_EMBED = 0.0002;
const JAW_PAD_CORNER = 0.002;

/**
 * The arm: a bar that leaves the pivot as a tab with a half-round end, drops behind the clamp,
 * runs back along the floor and rises into a lip. The lip ends in two prongs either side of a
 * small cable notch; the bar ends square where they carry on, so the joint is seamless.
 */
function buildArm(layout: HookLayout, uv: StripUvMode): BufferGeometry[] {
  const base: Omit<StripSpec, "from" | "to" | "width" | "endRadius" | "cornerRadius"> = {
    path: layout.arm,
    thickness: HOOK.armThickness,
    edgeRadius: HOOK.armEdge,
    uv,
  };
  const bar = buildStrip({ ...base, from: 0, to: layout.prongsFrom, width: HOOK.armWidth, endRadius: [ARM_EASE, 0], cornerRadius: [HOOK.armWidth / 2, 0] });
  const prongWidth = (HOOK.armWidth - HOOK.notchWidth) / 2;
  const prongs = [-1, 1].map((side) =>
    buildStrip({ ...base, from: layout.prongsFrom, to: layout.arm.length, width: prongWidth, endRadius: [0, ARM_EASE], cornerRadius: [0, prongWidth / 2] }).translate(
      0,
      0,
      (side * (HOOK.armWidth - prongWidth)) / 2,
    ),
  );
  return [bar, ...prongs];
}

export function buildHookGeometries(layout: HookLayout, uv: StripUvMode): HookGeometries {
  const hardware = buildHookHardware(layout);
  const clamp = buildStrip({
    path: layout.clamp,
    from: 0,
    to: layout.clamp.length,
    width: layout.width,
    thickness: HOOK.plate,
    edgeRadius: HOOK.plateEdge,
    endRadius: HOOK.plateEnd,
    cornerRadius: HOOK.plateCorner,
    uv,
  });
  const jawPad = buildStrip({
    path: layout.clamp,
    from: layout.topJaw[0] + JAW_PAD_START,
    to: layout.topJaw[1] - HOOK.jawPadInset,
    width: layout.width - 2 * HOOK.jawPadInset,
    thickness: HOOK.jawPad,
    offset: HOOK.plate / 2 + HOOK.jawPad / 2 - JAW_PAD_EMBED,
    edgeRadius: HOOK.jawPad / 2.2,
    endRadius: HOOK.jawPad / 2.2,
    cornerRadius: JAW_PAD_CORNER,
  });
  const liner = buildStrip({
    path: layout.arm,
    from: layout.liner[0],
    to: layout.liner[1],
    width: HOOK.armWidth + 2 * HOOK.liner,
    thickness: HOOK.armThickness + 2 * HOOK.liner,
    edgeRadius: HOOK.armEdge + HOOK.liner,
    endRadius: LINER_END,
    cornerRadius: LINER_CORNER,
  });
  return {
    frame: mergeParts([clamp, hardware.boss, ...buildArm(layout, uv)]),
    liner,
    fittings: hardware.fittings,
    steel: hardware.steel,
    rubber: mergeParts([jawPad, hardware.padFace]),
  };
}

/** The detail view frames the thumb wheel, the screw and the lower jaw. */
export function hookDetailFocus(layout: HookLayout): { center: Vector3; size: number } {
  return { center: new Vector3(HOOK.screwX - 0.006, layout.lowerJawTop * 0.6, 0), size: 0.05 };
}
