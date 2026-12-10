import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { groupGeometries, mergeParts, moved, scatter, type GeometryGroups, type Triple } from "../../geometry/parts";
import { buildRectFace } from "../../geometry/rect-face";
import { buildKnob } from "../shared/knob-geometry";
import { buildPanel, buildStandingBox } from "./box-geometry";
import type { AmplifierLayout } from "./layout";
import { meterHoles } from "./window-geometry";

/**
 * Chassis, front panel, ventilation slots and feet, merged per material.
 * - panel: the machined front (body colour), with openings for the meter windows;
 * - chassis: the steel cover of the integrated amplifier, the aluminium chassis of the valve
 *   amplifier or the DAC's machined case;
 * - vents: slots punched in the integrated amplifier's cover over its heat sinks;
 * - feet: turned feet (accent) standing on soft pads; the DAC stands on soft domes;
 * - screws: the pan-head screws that hold the cover or the chassis plates, low on each side.
 */
export type BodyGroup = "panel" | "chassis" | "vents" | "feet" | "pads" | "screws";

const VENT = { width: 0.0034, length: 0.046, pitch: 0.0088, rowGap: 0.016, innerMargin: 0.034, sideMargin: 0.048 } as const;
/** Slots are drawn as dark inlays a hair above the cover. */
const VENT_LIFT = 0.00012;
const QUARTER_TURN = Math.PI / 2;
const SCREW = { radius: 0.0029, height: 0.0011, rise: 0.0085, spread: 0.38 } as const;

function ventSlots(layout: AmplifierLayout): BufferGeometry {
  const { chassis } = layout;
  const top = chassis.bottomY + chassis.height + VENT_LIFT;
  const slot = buildRectFace({ outline: { halfWidth: VENT.width / 2, halfHeight: VENT.length / 2, radius: VENT.width / 2 }, z: 0 }).rotateX(-QUARTER_TURN);
  const positions: Triple[] = [];
  const end = chassis.width / 2 - VENT.sideMargin;
  const rowOffset = (VENT.length + VENT.rowGap) / 2;
  for (let x = VENT.innerMargin; x <= end; x += VENT.pitch) {
    for (const side of [-1, 1]) {
      for (const row of [-1, 1]) positions.push([side * x, top, chassis.centerZ + row * rowOffset]);
    }
  }
  return scatter(slot, positions);
}

/** Three screws low on each side wall: front, middle and back. */
function sideScrews(layout: AmplifierLayout): BufferGeometry {
  const { chassis } = layout;
  const head = buildLathe(roundedDiscProfile(SCREW.radius, SCREW.height, SCREW.height * 0.8), 24);
  const y = chassis.bottomY + SCREW.rise;
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (const share of [-SCREW.spread, 0, SCREW.spread]) {
      // Lathe axis +Y turned to point out of the side wall (±X); the head sits a hair inside it.
      parts.push(moved(head.clone(), [side * (chassis.width / 2 - 0.0003), y, chassis.centerZ + share * chassis.depth], [0, 0, -side * QUARTER_TURN]));
    }
  }
  head.dispose();
  return mergeParts(parts);
}

function feet(layout: AmplifierLayout): { feet: BufferGeometry[]; pads: BufferGeometry[] } {
  const { radius, height, padHeight, positions } = layout.feet;
  if (layout.params.style === "dac") {
    // Moulded rubber domes, the full stand height.
    const dome = buildLathe(roundedDiscProfile(radius, height + padHeight, (height + padHeight) * 0.6), 32);
    return { feet: [], pads: [scatter(dome, positions.map(([x, z]) => [x, 0, z] as const))] };
  }
  const body = buildKnob({ radius, height, chamfer: radius * 0.1 });
  const pad = buildLathe(roundedDiscProfile(radius * 0.92, padHeight, padHeight * 0.45), 40);
  return {
    feet: [scatter(body, positions.map(([x, z]) => [x, padHeight, z] as const))],
    pads: [scatter(pad, positions.map(([x, z]) => [x, 0, z] as const))],
  };
}

export function buildBodyGroups(layout: AmplifierLayout): GeometryGroups<BodyGroup> {
  const { chassis, panel } = layout;
  const box = buildStandingBox({
    width: chassis.width,
    height: chassis.height,
    depth: chassis.depth,
    cornerRadius: chassis.cornerRadius,
    topRadius: chassis.topRadius,
    bottomRadius: chassis.bottomRadius,
  });
  const parts: Record<BodyGroup, BufferGeometry[]> = { panel: [], chassis: [moved(box, [0, chassis.bottomY, chassis.centerZ])], vents: [], screws: [], ...feet(layout) };
  if (panel) {
    const front = buildPanel({
      width: panel.width,
      height: panel.height,
      thickness: panel.thickness,
      cornerRadius: panel.cornerRadius,
      edgeRadius: panel.edgeRadius,
      holes: meterHoles(layout.controls.windows, panel.centerY),
    });
    parts.panel.push(moved(front, [0, panel.centerY, panel.faceZ - panel.thickness]));
  }
  if (layout.params.style === "integrated") parts.vents.push(ventSlots(layout));
  if (panel) parts.screws.push(sideScrews(layout));
  return groupGeometries(parts);
}
