import { Matrix4, Quaternion, Vector3 } from "three";

import { outlinePointAt, type SuperellipseShape } from "../../geometry/superellipse";
import type { OverEarLayout } from "./layout";

/**
 * Cup frame helpers. Angles are authored "front based": 0° points to the front of the
 * headphones (+Z), 90° straight up, 180° to the back. Each cup's local x axis points to the
 * front on the left cup and to the back on the right cup, so the helpers convert.
 */
export type CupSide = "left" | "right";

const DEG = Math.PI / 180;

export function sideSign(side: CupSide): 1 | -1 {
  return side === "right" ? 1 : -1;
}

/** Local outline angle (radians) for a front-based angle in degrees. */
export function localTheta(side: CupSide, frontDegrees: number): number {
  const theta = frontDegrees * DEG;
  return side === "left" ? theta : Math.PI - theta;
}

export interface WallPlacement {
  position: Vector3;
  quaternion: Quaternion;
}

/**
 * Pose of a part standing on the cup's side wall: local +Z along the outward wall normal,
 * local +X along the outline, local +Y along the cup axis.
 */
export function wallPlacement(shape: SuperellipseShape, theta: number, z: number, offset = 0): WallPlacement {
  const [x, y] = outlinePointAt(shape, theta, offset);
  const [xOut, yOut] = outlinePointAt(shape, theta, offset + 1e-3);
  const normal = new Vector3(xOut - x, yOut - y, 0).normalize();
  const tangent = new Vector3(-normal.y, normal.x, 0);
  const axis = new Vector3(0, 0, 1);
  const basis = new Matrix4().makeBasis(tangent, axis, normal);
  return { position: new Vector3(x, y, z), quaternion: new Quaternion().setFromRotationMatrix(basis) };
}

/** World transform of a cup group. */
export function cupTransform(layout: OverEarLayout, side: CupSide) {
  const sign = sideSign(side);
  return {
    position: new Vector3(sign * layout.innerX, layout.cupCenterY, 0),
    rotationY: (sign * Math.PI) / 2,
  };
}

/** Converts a point from a cup's local frame to the headphone frame. */
export function cupToWorld(layout: OverEarLayout, side: CupSide, local: Vector3): Vector3 {
  const { position, rotationY } = cupTransform(layout, side);
  return local.clone().applyAxisAngle(new Vector3(0, 1, 0), rotationY).add(position);
}
