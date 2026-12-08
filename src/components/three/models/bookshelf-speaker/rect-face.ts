import { Path, Shape, ShapeGeometry, Vector2, type BufferGeometry } from "three";

import { addTangents } from "../../geometry/tangents";
import { DEFAULT_CORNER_STEPS, sampleRectOutline, type RectOutline } from "./rect-outline";

/**
 * Flat face of a rounded-rectangle outline with openings: a speaker baffle with its driver
 * cut-outs, a back panel with its port. The outer edge uses exactly the points of the loft ring
 * it closes, so face and loft meet without cracks. UVs are x, y in metres (wood grain runs up the
 * panel, the way veneer is laid on a baffle).
 */
export type FaceHole =
  | { kind: "circle"; x: number; y: number; radius: number }
  | { kind: "rect"; x: number; y: number; outline: RectOutline };

const HOLE_SEGMENTS = 72;

function holePath(hole: FaceHole, cornerSteps: number): Path {
  if (hole.kind === "circle") {
    const path = new Path();
    path.absarc(hole.x, hole.y, hole.radius, 0, Math.PI * 2, false);
    return new Path(path.getPoints(HOLE_SEGMENTS));
  }
  const sampled = sampleRectOutline(hole.outline, cornerSteps);
  const points: Vector2[] = [];
  for (let index = 0; index < sampled.count - 1; index += 1) points.push(new Vector2(hole.x + sampled.x[index], hole.y + sampled.y[index]));
  return new Path(points);
}

/** Reverses every triangle and the normals, so the face looks down −Z. */
function flipFace(geometry: BufferGeometry) {
  const index = geometry.getIndex();
  if (index) {
    for (let offset = 0; offset < index.count; offset += 3) {
      const second = index.getX(offset + 1);
      index.setX(offset + 1, index.getX(offset + 2));
      index.setX(offset + 2, second);
    }
    index.needsUpdate = true;
  }
  const normals = geometry.getAttribute("normal");
  for (let vertex = 0; vertex < normals.count; vertex += 1) normals.setXYZ(vertex, 0, 0, -1);
  normals.needsUpdate = true;
}

export interface RectFaceSpec {
  outline: RectOutline;
  z: number;
  holes?: readonly FaceHole[];
  /** +1 faces +Z (front), −1 faces −Z (back). */
  facing?: 1 | -1;
  cornerSteps?: number;
}

export function buildRectFace({ outline, z, holes = [], facing = 1, cornerSteps = DEFAULT_CORNER_STEPS }: RectFaceSpec): BufferGeometry {
  const sampled = sampleRectOutline(outline, cornerSteps);
  const points: Vector2[] = [];
  for (let index = 0; index < sampled.count - 1; index += 1) points.push(new Vector2(sampled.x[index], sampled.y[index]));
  const shape = new Shape(points);
  shape.holes = holes.map((hole) => holePath(hole, cornerSteps));
  const geometry = new ShapeGeometry(shape, 1);
  if (facing === -1) flipFace(geometry);
  geometry.translate(0, 0, z);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return addTangents(geometry);
}
