import type { Object3D, PerspectiveCamera } from "three";

import { collectDetailPoints, collectFitPoints, fitView, withGroundMargin, type CameraPose, type ViewPreset } from "./camera-fit";

/**
 * Share of the footprint added around the model as ground points, so the soft contact shadow is
 * framed with the product instead of being cut by the image edge.
 */
export const SHADOW_MARGIN = 0.08;

/** Camera pose that frames a model (or its detail-focus box) for a view preset. */
export function frameModel(root: Object3D, preset: ViewPreset, aspect: number): CameraPose {
  const points = collectFitPoints(root);
  const detail = preset.focusDetail ? collectDetailPoints(root) : null;
  return fitView(detail ?? withGroundMargin(points, SHADOW_MARGIN), preset, aspect);
}

export function applyCameraPose(camera: PerspectiveCamera, pose: CameraPose) {
  camera.position.copy(pose.position);
  camera.fov = pose.fov;
  camera.near = pose.near;
  camera.far = pose.far;
  camera.lookAt(pose.target);
  camera.updateProjectionMatrix();
}
