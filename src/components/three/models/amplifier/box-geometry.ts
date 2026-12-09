import type { BufferGeometry } from "three";

import { mergeParts } from "../../geometry/parts";
import { buildRectFace, type FaceHole } from "../../geometry/rect-face";
import { backRoundOver, buildRectLoft, frontRoundOver, type RectRing } from "../../geometry/rect-loft";
import { insetOutline, type RectOutline } from "../../geometry/rect-outline";

/**
 * Machined and folded boxes of the amplifiers: chassis and covers standing on the ground, and
 * thick front panels with windows. Walls carry "along" UVs (u runs
 * round the box) so brushed aluminium is brushed horizontally, the way a panel is finished;
 * flat faces carry planar UVs for the same reason.
 */
const QUARTER_TURN = Math.PI / 2;
/** Back edges of panels are only broken, not rounded. */
const BROKEN_EDGE = 0.0004;

export interface StandingBoxSpec {
  width: number;
  height: number;
  depth: number;
  /** Radius of the four vertical edges. */
  cornerRadius: number;
  topRadius: number;
  bottomRadius: number;
}

/**
 * Box standing on y = 0, centred on x = z = 0: walls lofted up from the bottom edge to the top
 * edge, flat bottom and top faces. The texture seam of the walls sits at the middle of the back.
 */
export function buildStandingBox(spec: StandingBoxSpec): BufferGeometry {
  const outline: RectOutline = { halfWidth: spec.width / 2, halfHeight: spec.depth / 2, radius: spec.cornerRadius };
  const rings: RectRing[] = [...backRoundOver(outline, 0, spec.bottomRadius), ...frontRoundOver(outline, spec.height, spec.topRadius)];
  const walls = buildRectLoft(rings, { uv: "along" });
  const bottom = buildRectFace({ outline: insetOutline(outline, spec.bottomRadius), z: 0, facing: -1 });
  const top = buildRectFace({ outline: insetOutline(outline, spec.topRadius), z: spec.height });
  // Loft axis +Z becomes +Y; the outline's start (middle of its bottom side) ends up at the back.
  return mergeParts([walls, bottom, top]).rotateX(-QUARTER_TURN).rotateY(Math.PI);
}

export interface PanelSpec {
  width: number;
  height: number;
  thickness: number;
  cornerRadius: number;
  /** Round-over of the front face's edge. */
  edgeRadius: number;
  /** Windows cut through the front face (centred coordinates). */
  holes?: readonly FaceHole[];
}

/** Front panel centred on x = y = 0, back face at z = 0, front face at z = thickness. */
export function buildPanel(spec: PanelSpec): BufferGeometry {
  const outline: RectOutline = { halfWidth: spec.width / 2, halfHeight: spec.height / 2, radius: spec.cornerRadius };
  const rings: RectRing[] = [...backRoundOver(outline, 0, BROKEN_EDGE), ...frontRoundOver(outline, spec.thickness, spec.edgeRadius)];
  const walls = buildRectLoft(rings, { uv: "along" });
  const back = buildRectFace({ outline: insetOutline(outline, BROKEN_EDGE), z: 0, facing: -1 });
  const front = buildRectFace({ outline: insetOutline(outline, spec.edgeRadius), z: spec.thickness, holes: spec.holes });
  return mergeParts([walls, back, front]);
}
