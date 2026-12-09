import type { Object3D, PerspectiveCamera } from "three";

import {
  collectDetailPoints,
  collectFitPoints,
  fitView,
  pointsRadius,
  withGroundMargin,
  withShadowOutline,
  type CameraPose,
  type ViewPreset,
} from "./camera-fit";
import { shadowOutline } from "./shadow-extent";

/**
 * Share of the footprint added around the model as ground points: room around the product's base
 * that counts as part of the subject, part of how every view of the photography is composed.
 */
export const GROUND_MARGIN = 0.08;

/**
 * Framing sample of a model from its world-space points: the silhouette and the ground margin
 * (framed to the view's fill), plus the outline of its contact shadow (kept inside the frame).
 * `radius` is the radius the studio stage is given (it sets the softness, so the reach, of the
 * shadow); the sample of an exploded model takes the radius of the assembled one, as the stage does.
 */
export function framingPoints(points: Float32Array, radius: number): Float32Array {
  return withShadowOutline(withGroundMargin(points, GROUND_MARGIN), shadowOutline(points, radius));
}

/** Camera pose that frames a model (or its detail-focus box) for a view preset. */
export function frameModel(root: Object3D, preset: ViewPreset, aspect: number): CameraPose {
  const points = collectFitPoints(root);
  const detail = preset.focusDetail ? collectDetailPoints(root) : null;
  return fitView(detail ?? framingPoints(points, pointsRadius(points)), preset, aspect);
}

export function applyCameraPose(camera: PerspectiveCamera, pose: CameraPose) {
  camera.position.copy(pose.position);
  camera.fov = pose.fov;
  camera.near = pose.near;
  camera.far = pose.far;
  camera.lookAt(pose.target);
  camera.updateProjectionMatrix();
}
