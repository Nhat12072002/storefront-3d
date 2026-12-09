import type { BufferGeometry } from "three";

import { buildLathe } from "../../geometry/lathe";
import { groupGeometries, mergeParts, moved, type GeometryGroups, type Triple } from "../../geometry/parts";
import { buildRectLoft, type RectRing } from "../../geometry/rect-loft";
import { insetOutline, type RectOutline } from "../../geometry/rect-outline";
import { buildStandingBox } from "./box-geometry";
import type { CageLayout, TubeDeck } from "./tube-layout";

/**
 * The valve amplifier's deck apart from the valves: the transformer covers along the back and
 * the welded wire cage over the valves (a flat-bar frame at the foot and the top, round wires
 * between them and across the top, spaced so the glass stays in view).
 */
export type DeckGroup = "transformers" | "cage";

const QUARTER_TURN = Math.PI / 2;
const TRANSFORMER = { corner: 0.012, top: 0.008, bottom: 0.0012 } as const;
const CAGE = {
  corner: 0.008,
  /** Flat bar of the frames: thickness, and height of the foot and top frames. */
  bar: 0.0015,
  footHeight: 0.005,
  topHeight: 0.0055,
  wireRadius: 0.0008,
  /** Spacing of the wires, centre to centre. */
  pitch: 0.018,
} as const;

/**
 * Closed flat-bar ring of `outline` from `bottom` up `height`, `bar` thick (outer wall, top,
 * inner wall, bottom; twin rings make crisp edges). Lofted along +Z, then stood up with the
 * texture seam at the back.
 */
function frameRing(outline: RectOutline, bottom: number, height: number): BufferGeometry {
  const inner = insetOutline(outline, CAGE.bar);
  const top = bottom + height;
  const rings: RectRing[] = [
    { outline, z: bottom },
    { outline, z: top },
    { outline, z: top },
    { outline: inner, z: top },
    { outline: inner, z: top },
    { outline: inner, z: bottom },
    { outline: inner, z: bottom },
    { outline, z: bottom },
  ];
  return buildRectLoft(rings, { uv: "along" }).rotateX(-QUARTER_TURN).rotateY(Math.PI);
}

/** Round wire of `length` along +Y from the origin. */
function wire(length: number): BufferGeometry {
  const r = CAGE.wireRadius;
  return buildLathe([[0, 0], [r, 0], [r, length], [0, length]], 10);
}

/** Evenly spaced stations from −half to +half, about `pitch` apart, ends included. */
function stations(half: number): number[] {
  const count = Math.max(Math.round((half * 2) / CAGE.pitch), 1);
  return Array.from({ length: count + 1 }, (_, index) => -half + (index * half * 2) / count);
}

function cage(layout: CageLayout): BufferGeometry {
  const { halfWidth, frontZ, backZ, bottomY, topY } = layout;
  const centerZ = (frontZ + backZ) / 2;
  const outline: RectOutline = { halfWidth, halfHeight: (frontZ - backZ) / 2, radius: CAGE.corner };
  const parts: BufferGeometry[] = [frameRing(outline, 0, CAGE.footHeight), frameRing(outline, topY - bottomY - CAGE.topHeight, CAGE.topHeight)];
  // Upright wires run along the middle of the bar, from inside the foot frame into the top frame.
  const middle = insetOutline(outline, CAGE.bar / 2);
  const straightX = middle.halfWidth - CAGE.corner;
  const straightZ = middle.halfHeight - CAGE.corner;
  const uprightFrom = CAGE.footHeight * 0.5;
  const uprightLength = topY - bottomY - CAGE.topHeight * 0.5 - uprightFrom;
  const uprights: Triple[] = [];
  const acrossX = stations(straightX);
  for (const x of acrossX) uprights.push([x, uprightFrom, middle.halfHeight], [x, uprightFrom, -middle.halfHeight]);
  for (const z of stations(straightZ)) uprights.push([middle.halfWidth, uprightFrom, z], [-middle.halfWidth, uprightFrom, z]);
  const upright = wire(uprightLength);
  for (const position of uprights) parts.push(moved(upright.clone(), position));
  upright.dispose();
  // Wires across the top, front to back, flush with the top of the frame.
  const across = wire(middle.halfHeight * 2);
  const acrossY = topY - bottomY - CAGE.wireRadius - 0.0002;
  for (const x of acrossX.slice(1, -1)) parts.push(moved(across.clone(), [x, acrossY, -middle.halfHeight], [QUARTER_TURN, 0, 0]));
  across.dispose();
  return moved(mergeParts(parts), [0, bottomY, centerZ]);
}

export function buildDeckGroups(deck: TubeDeck): GeometryGroups<DeckGroup> {
  const transformers = deck.transformers.map((transformer) =>
    moved(
      buildStandingBox({
        width: transformer.width,
        height: transformer.height,
        depth: transformer.depth,
        cornerRadius: TRANSFORMER.corner,
        topRadius: TRANSFORMER.top,
        bottomRadius: TRANSFORMER.bottom,
      }),
      [transformer.x, deck.deckY, transformer.z],
    ),
  );
  return groupGeometries<DeckGroup>({ transformers, cage: [cage(deck.cage)] });
}
