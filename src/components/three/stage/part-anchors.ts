import { Box3, InstancedMesh, Matrix4, Mesh, Vector3, type Camera, type Object3D } from "three";

import { projectToStill } from "../hero/callout-anchors";
import type { CalloutPoint } from "../hero/hero-frame";

/**
 * Pins the numbered dots of a parts drawing to a model's named parts (src/lib/three/product-parts.ts).
 * A part's anchor is a point of its own bounding box, kept in the part's local space: every frame
 * it is carried to the world with the part, so a dot rides with a layer as the cups come apart,
 * and projected with the camera of the frame (or of the still, for the rendered anatomy stills).
 *
 * The box is measured with every mesh under the part, hidden ones included (a driver is hidden
 * while the cup is closed), so an anchor does not depend on the explode amount it was taken at.
 */

/**
 * Where on its box a part's dot sits, per local axis, as a share of the box's half-size: [0, 0, 0]
 * is the centre, [0, 1, 0] the middle of the top face.
 */
export type AnchorOffset = readonly [number, number, number];

/**
 * Offsets for the parts whose box centre is not on the part: rings and arches would put their
 * dot in the empty middle. In the cup's frame (over-ear/cup-frame.ts) local y is up and, on the
 * right cup, local −x points to the front, so [−0.56, 0.56, 0] lies on the middle of a round
 * cushion at its upper front, and [−0.7, −0.7, 0] on a round yoke ring at its lower front (apart
 * from the cushion's dot).
 */
export const PART_ANCHOR_OFFSETS: Readonly<Record<string, AnchorOffset>> = {
  "cushion-right": [-0.56, 0.56, 0],
  "yoke-right": [-0.7, -0.7, 0],
  headband: [0, 1, 0],
};

const CENTRE: AnchorOffset = [0, 0, 0];

export interface PartAnchor {
  /** The part's object name (PartEntry.part). */
  part: string;
  object: Object3D;
  /** The anchor in the object's local space. */
  local: Vector3;
}

const scratchBox = new Box3();
const scratchMatrix = new Matrix4();
const scratchInverse = new Matrix4();

/** Box of every mesh under `object` in the object's own local space (empty when it has none). */
export function localBounds(object: Object3D, out = new Box3()): Box3 {
  out.makeEmpty();
  object.updateWorldMatrix(true, true);
  scratchInverse.copy(object.matrixWorld).invert();
  object.traverse((child) => {
    if (!(child instanceof Mesh) || child.userData.excludeFromFit) return;
    let box: Box3 | null;
    if (child instanceof InstancedMesh) {
      if (child.boundingBox === null) child.computeBoundingBox();
      box = child.boundingBox;
    } else {
      if (child.geometry.boundingBox === null) child.geometry.computeBoundingBox();
      box = child.geometry.boundingBox;
    }
    if (!box || box.isEmpty()) return;
    scratchMatrix.multiplyMatrices(scratchInverse, child.matrixWorld);
    out.union(scratchBox.copy(box).applyMatrix4(scratchMatrix));
  });
  return out;
}

/**
 * Anchors for the named parts found under `root`, in the order asked; a name the model does not
 * have is skipped. `offsets` places a part's dot on its box (PART_ANCHOR_OFFSETS by default).
 */
export function anchorParts(
  root: Object3D,
  names: readonly string[],
  offsets: Readonly<Record<string, AnchorOffset>> = PART_ANCHOR_OFFSETS,
): PartAnchor[] {
  const anchors: PartAnchor[] = [];
  const box = new Box3();
  const size = new Vector3();
  for (const part of names) {
    const object = root.getObjectByName(part);
    if (!object) continue;
    localBounds(object, box);
    if (box.isEmpty()) continue;
    const [x, y, z] = offsets[part] ?? CENTRE;
    const local = box.getCenter(new Vector3());
    box.getSize(size).multiplyScalar(0.5);
    local.x += x * size.x;
    local.y += y * size.y;
    local.z += z * size.z;
    anchors.push({ part, object, local });
  }
  return anchors;
}

/** The anchor's world position now (its part may have moved since it was taken). */
export function anchorWorldPosition(anchor: Pick<PartAnchor, "object" | "local">, out: Vector3): Vector3 {
  anchor.object.updateWorldMatrix(true, false);
  return anchor.object.localToWorld(out.copy(anchor.local));
}

export interface ProjectedAnchor extends CalloutPoint {
  part: string;
}

/**
 * Where each anchor falls on a still, in percent of the square picture (as the hero's callouts
 * are given), for the still's own camera (`widen` 1) or a lens `widen` times wider.
 */
export function projectAnchors(anchors: readonly PartAnchor[], camera: Camera, widen = 1): ProjectedAnchor[] {
  camera.updateMatrixWorld();
  const world = new Vector3();
  return anchors.map((anchor) => {
    const point = projectToStill(anchorWorldPosition(anchor, world), camera, widen, { x: 0, y: 0 });
    return { part: anchor.part, x: point.x, y: point.y };
  });
}

/**
 * Projects a world point into CSS pixels of a frame `width` × `height` drawn by `camera` (whose
 * matrices must be current). Returns false when the point is behind the camera.
 */
export function projectToFrame(world: Vector3, camera: Camera, width: number, height: number, out: CalloutPoint): boolean {
  const ndc = world.project(camera);
  out.x = ((ndc.x + 1) / 2) * width;
  out.y = ((1 - ndc.y) / 2) * height;
  return ndc.z < 1;
}
