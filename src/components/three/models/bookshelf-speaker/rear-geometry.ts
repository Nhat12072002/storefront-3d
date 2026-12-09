import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { groupGeometries, moved, scatter, type GeometryGroups, type Triple } from "../../geometry/parts";
import { buildRectSlab } from "../../geometry/rect-loft";
import { buildKnob } from "../shared/knob-geometry";
import type { BookshelfLayout } from "./layout";

/**
 * Connection panel on the back of a cabinet, in the cabinet's frame (back panel at
 * z = −depth / 2, parts standing out of it towards −Z):
 * - an active speaker (the left B2, every monitor) carries the amplifier plate: two columns of
 *   RCA inputs, the power inlet, the room switches and, on a pair, the posts that feed the
 *   passive speaker;
 * - a passive speaker carries a small terminal plate with one pair of binding posts, or two
 *   (bi-wiring) on a tower.
 */
export type RearPart = "plate" | "plastic" | "metal" | "holes";

const QUARTER_TURN = Math.PI / 2;
const PLATE = { thickness: 0.0022, corner: 0.004, edge: 0.0008, margin: 0.026 } as const;
const POST = { radius: 0.0056, height: 0.015, ridges: 14, collarRadius: 0.0068, collarHeight: 0.0025 } as const;
const RCA = { radius: 0.0041, height: 0.0072, hole: 0.0019, pitch: 0.0145 } as const;
const INLET = { width: 0.024, height: 0.015, depth: 0.004 } as const;
const SWITCH = { width: 0.0075, height: 0.0125, depth: 0.0018, lever: 0.0055 } as const;

interface PlateSpec {
  width: number;
  height: number;
  /** Plate centre in the cabinet frame. */
  y: number;
}

function plateSpec(layout: BookshelfLayout, active: boolean): PlateSpec {
  const { width, cabinetHeight, spec } = layout;
  const bottom = -cabinetHeight / 2 + PLATE.margin + (spec.stand === "plinth" ? 0.05 : 0);
  if (active) {
    const plateWidth = Math.min(width - 0.05, 0.13);
    const plateHeight = Math.min(cabinetHeight * 0.42, 0.115);
    return { width: plateWidth, height: plateHeight, y: bottom + plateHeight / 2 };
  }
  const plateHeight = spec.stand === "plinth" ? 0.09 : 0.05;
  return { width: 0.064, height: plateHeight, y: bottom + plateHeight / 2 };
}

/** Pan of a part standing out of the back panel: lathe axis +Y turned to −Z. */
const OUTWARD: Triple = [-QUARTER_TURN, 0, 0];

function postPositions(plate: PlateSpec, active: boolean, bodyFace: number, rows: number): Triple[] {
  const spacing = 0.021;
  if (active) return [-1, 1].map((side) => [plate.width * 0.26 + side * spacing * 0.5, plate.y + plate.height * 0.22, bodyFace] as const);
  const positions: Triple[] = [];
  for (let row = 0; row < rows; row += 1) {
    const y = plate.y + (rows === 1 ? 0 : (row - 0.5) * plate.height * 0.48);
    for (const side of [-1, 1]) positions.push([side * spacing * 0.5, y, bodyFace]);
  }
  return positions;
}

export function buildRearGroups(layout: BookshelfLayout, active: boolean): GeometryGroups<RearPart> {
  const plate = plateSpec(layout, active);
  const face = layout.back - PLATE.thickness;
  const parts: Record<RearPart, BufferGeometry[]> = { plate: [], plastic: [], metal: [], holes: [] };

  const outline = { halfWidth: plate.width / 2, halfHeight: plate.height / 2, radius: PLATE.corner };
  // Planar UVs: the plate is brushed straight across.
  parts.plate.push(moved(buildRectSlab({ outline, back: face, front: layout.back + 0.0002, backRadius: PLATE.edge, frontRadius: 0.0001, uv: "planar" }), [0, plate.y, 0]));

  // Binding posts: knurled plastic caps on a metal collar.
  const posts = postPositions(plate, active, face, layout.spec.stand === "plinth" ? 2 : 1);
  if (active && !layout.params.pair) posts.length = 0;
  if (posts.length > 0) {
    const cap = buildKnob({ radius: POST.radius, height: POST.height, chamfer: 0.0009, ridges: POST.ridges, ridgeDepth: 0.0003 });
    const collar = buildLathe(roundedDiscProfile(POST.collarRadius, POST.collarHeight, 0.0006), 40);
    parts.plastic.push(scatter(cap, posts.map(([x, y, z]) => [x, y, z - POST.collarHeight] as const), OUTWARD));
    parts.metal.push(scatter(collar, posts, OUTWARD));
  }

  if (active) {
    // Two columns of RCA inputs (left above right), nickel collars with dark centres.
    const sockets: Triple[] = [];
    for (const column of [0, 1]) {
      for (const row of [0, 1]) sockets.push([-plate.width * 0.36 + column * RCA.pitch * 1.25, plate.y + plate.height * (0.3 - row * 0.24), face]);
    }
    const collar = buildKnob({ radius: RCA.radius, height: RCA.height, chamfer: 0.0005 });
    const hole = buildLathe(roundedDiscProfile(RCA.hole, 0.0004, 0.0002), 20);
    parts.metal.push(scatter(collar, sockets, OUTWARD));
    parts.holes.push(scatter(hole, sockets.map(([x, y, z]) => [x, y, z - RCA.height] as const), OUTWARD));

    // Power inlet: a moulded shroud with a dark recess, low on the plate.
    const inlet = { halfWidth: INLET.width / 2, halfHeight: INLET.height / 2, radius: 0.002 };
    const inletY = plate.y - plate.height * 0.28;
    parts.plastic.push(moved(buildRectSlab({ outline: inlet, back: -INLET.depth, front: 0.0002, backRadius: 0.0008, frontRadius: 0.0001 }), [plate.width * 0.24, inletY, face]));
    const recess = { halfWidth: INLET.width / 2 - 0.0028, halfHeight: INLET.height / 2 - 0.0026, radius: 0.0012 };
    parts.holes.push(moved(buildRectSlab({ outline: recess, back: -INLET.depth - 0.0002, front: -INLET.depth + 0.001, backRadius: 0.0002, frontRadius: 0.0001 }), [plate.width * 0.24, inletY, face]));

    // Room switches: small toggles in a row.
    const count = layout.params.format === "monitor" ? 3 : 1;
    const switchBody = { halfWidth: SWITCH.width / 2, halfHeight: SWITCH.height / 2, radius: 0.0012 };
    const lever = { halfWidth: SWITCH.width * 0.22, halfHeight: SWITCH.lever / 2, radius: SWITCH.width * 0.2 };
    for (let index = 0; index < count; index += 1) {
      const x = -plate.width * 0.36 + index * 0.014;
      const y = plate.y - plate.height * 0.28;
      parts.holes.push(moved(buildRectSlab({ outline: switchBody, back: -SWITCH.depth, front: 0.0002, backRadius: 0.0005, frontRadius: 0.0001 }), [x, y, face]));
      parts.plastic.push(moved(buildRectSlab({ outline: lever, back: -SWITCH.depth - 0.004, front: -SWITCH.depth + 0.0005, backRadius: 0.0008, frontRadius: 0.0001 }), [x, y + SWITCH.height * 0.18, face]));
    }
  }
  return groupGeometries(parts);
}
