import { PlaneGeometry, type BufferGeometry } from "three";

import { groupGeometries, moved, type GeometryGroups } from "../../geometry/parts";
import { buildRectFace, type FaceHole } from "../../geometry/rect-face";
import { buildRectSlab } from "../../geometry/rect-loft";
import type { RectOutline } from "../../geometry/rect-outline";
import { buildRectWell, rectWellOpening } from "../../geometry/rect-well";
import { addTangents } from "../../geometry/tangents";
import type { WindowPlacement } from "./front-layout";
import { METER_SCALE, needleAngle } from "./meter-texture";

/**
 * Meter windows: an opening with a rounded lip cut into the panel, dark walls down to the backlit
 * card, the needle a little in front of the card and the glass just behind the lip. Displays are
 * a flush pane of black glass on the face instead (the readout glows through it).
 */
export const WINDOW_LIP = 0.0011;
const METER_CORNER = 0.003;
const DISPLAY_CORNER = 0.0015;
/** The glass sits this far behind the bottom of the lip. */
const GLASS_SET_BACK = 0.0006;
const NEEDLE = { width: 0.0008, thickness: 0.0003, standoff: 0.0016, overshoot: 0.05 } as const;
const DISPLAY_PANE = { proud: 0.0005, sunk: 0.0004, edge: 0.00025 } as const;

export function windowOutline(window: WindowPlacement): RectOutline {
  return { halfWidth: window.width / 2, halfHeight: window.height / 2, radius: window.kind === "meter" ? METER_CORNER : DISPLAY_CORNER };
}

/** Openings a panel centred at `centerY` needs for its meter windows. */
export function meterHoles(windows: readonly WindowPlacement[], centerY: number): FaceHole[] {
  return windows
    .filter((window) => window.kind === "meter")
    .map((window) => ({ kind: "rect" as const, x: window.x, y: window.y - centerY, outline: rectWellOpening(windowOutline(window), WINDOW_LIP) }));
}

export type MeterGroup = "wells" | "cards" | "needles" | "glass";

function needle(window: WindowPlacement, z: number): BufferGeometry {
  const length = (METER_SCALE.arcRadius + NEEDLE.overshoot) * window.height;
  const blade = buildRectSlab({
    outline: { halfWidth: NEEDLE.width / 2, halfHeight: length / 2, radius: NEEDLE.width / 2 },
    back: -NEEDLE.thickness / 2,
    front: NEEDLE.thickness / 2,
    backRadius: 0.0001,
    frontRadius: 0.0001,
  });
  // Swing clockwise (seen from the front) by the needle angle about the pivot under the window.
  blade.translate(0, length / 2, 0);
  return moved(blade, [window.x, window.y - METER_SCALE.pivotDrop * window.height, z], [0, 0, -needleAngle(window.level)]);
}

/** Card planes span the window exactly; their corners hide behind the panel face. */
function card(window: WindowPlacement, z: number): BufferGeometry {
  return addTangents(new PlaneGeometry(window.width, window.height).translate(window.x, window.y, z));
}

export function buildMeterGroups(windows: readonly WindowPlacement[], faceZ: number, depth: number): GeometryGroups<MeterGroup> {
  const parts: Record<MeterGroup, BufferGeometry[]> = { wells: [], cards: [], needles: [], glass: [] };
  for (const window of windows) {
    if (window.kind !== "meter") continue;
    const outline = windowOutline(window);
    parts.wells.push(moved(buildRectWell(outline, depth, WINDOW_LIP), [window.x, window.y, faceZ]));
    parts.cards.push(card(window, faceZ - depth + 0.0001));
    parts.glass.push(buildRectFace({ outline, z: faceZ - WINDOW_LIP - GLASS_SET_BACK }).translate(window.x, window.y, 0));
    parts.needles.push(needle(window, faceZ - depth + NEEDLE.standoff));
  }
  return groupGeometries(parts);
}

/** Flush black-glass pane of a display, with UVs spanning 0..1 across the readout. */
export function buildDisplayPane(window: WindowPlacement, faceZ: number): BufferGeometry {
  const pane = buildRectSlab({
    outline: windowOutline(window),
    back: -DISPLAY_PANE.sunk,
    front: DISPLAY_PANE.proud,
    backRadius: DISPLAY_PANE.edge,
    frontRadius: DISPLAY_PANE.edge,
  });
  const uv = pane.getAttribute("uv");
  for (let index = 0; index < uv.count; index += 1) {
    uv.setXY(index, uv.getX(index) / window.width + 0.5, uv.getY(index) / window.height + 0.5);
  }
  uv.needsUpdate = true;
  return pane.translate(window.x, window.y, faceZ);
}
