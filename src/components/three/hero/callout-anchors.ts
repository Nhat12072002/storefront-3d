import { PerspectiveCamera, Raycaster, Vector2, Vector3, type Camera, type Object3D } from "three";

import type { CameraPose } from "../stage/camera-fit";
import type { CalloutPoint } from "./hero-frame";

/**
 * Pins the hero's callouts to the live model. A callout is drawn at a point of the still (percent
 * of the square picture); the point is found on the model by casting a ray from the still's own
 * camera, and remembered in the local space of the part it lands on. Every frame the point is
 * projected again, so a callout follows its part through a turn and rides with a cup as it opens.
 */

export interface CalloutAnchor {
  object: Object3D;
  /** The point in the object's local space. */
  local: Vector3;
  /** Projection of the point in the resting pose, in percent of the still frame. */
  rest: CalloutPoint;
}

/** Rings of extra rays (percent of the frame) tried when a dot sits just off the silhouette. */
const SEARCH_RADII = [0.6, 1.2, 2, 3];
const SEARCH_STEPS = 8;

/** Visible all the way up and counted as product (not the invisible detail box, not a hidden driver). */
function isRenderedPart(object: Object3D): boolean {
  if (object.userData.excludeFromFit) return false;
  for (let current: Object3D | null = object; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

function percentToNdc(point: CalloutPoint, out: Vector2): Vector2 {
  return out.set(point.x / 50 - 1, 1 - point.y / 50);
}

/** The camera of the still: the resting pose with the still's own lens and a square frame. */
export function stillCamera(fit: CameraPose): PerspectiveCamera {
  const camera = new PerspectiveCamera(fit.fov, 1, fit.near, fit.far);
  camera.position.copy(fit.position);
  camera.lookAt(fit.target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
}

/** Projects a world point into percent of the still frame, for a camera whose lens is `widen` times wider. */
export function projectToStill(world: Vector3, camera: Camera, widen: number, out: CalloutPoint): CalloutPoint {
  const ndc = world.project(camera);
  out.x = (ndc.x * widen + 1) * 50;
  out.y = (1 - ndc.y * widen) * 50;
  return out;
}

function castAt(raycaster: Raycaster, camera: PerspectiveCamera, root: Object3D, point: CalloutPoint, ndc: Vector2) {
  raycaster.setFromCamera(percentToNdc(point, ndc), camera);
  return raycaster.intersectObject(root, true).find((hit) => isRenderedPart(hit.object)) ?? null;
}

/**
 * Finds the part under each callout dot of the still. A dot that misses the model by a hair is
 * moved to the nearest hit within a few percent; one that misses entirely stays on the ray at the
 * depth of the product's centre, pinned to the model root.
 */
export function anchorCallouts(root: Object3D, fit: CameraPose, points: readonly CalloutPoint[]): CalloutAnchor[] {
  root.updateWorldMatrix(true, true);
  const camera = stillCamera(fit);
  const raycaster = new Raycaster();
  const ndc = new Vector2();

  return points.map((point) => {
    let hit = castAt(raycaster, camera, root, point, ndc);
    for (let ring = 0; !hit && ring < SEARCH_RADII.length; ring += 1) {
      for (let step = 0; !hit && step < SEARCH_STEPS; step += 1) {
        const angle = (step / SEARCH_STEPS) * Math.PI * 2;
        const radius = SEARCH_RADII[ring];
        hit = castAt(raycaster, camera, root, { x: point.x + Math.cos(angle) * radius, y: point.y + Math.sin(angle) * radius }, ndc);
      }
    }
    const object = hit?.object ?? root;
    let world: Vector3;
    if (hit) {
      world = hit.point.clone();
    } else {
      raycaster.setFromCamera(percentToNdc(point, ndc), camera);
      world = raycaster.ray.at(fit.distance, new Vector3());
    }
    const local = object.worldToLocal(world.clone());
    return { object, local, rest: projectToStill(world.clone(), camera, 1, { x: 0, y: 0 }) };
  });
}
