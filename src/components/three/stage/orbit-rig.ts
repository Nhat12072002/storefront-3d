import { MathUtils, Vector3, type PerspectiveCamera } from "three";

import type { CameraPose } from "./camera-fit";

/**
 * A camera described the way it moves on a product set: around a target, by azimuth, elevation and
 * distance, with a lens. Every live camera (product viewer, hero choreography) eases through an
 * OrbitRig: seven critically damped springs that start and stop without a jolt, so view changes,
 * drags and scroll-driven moves share one feel. No allocation per frame.
 */
export interface OrbitPose {
  /** Radians around +Y; 0 = front (+Z). */
  azimuth: number;
  /** Radians above the horizon. */
  elevation: number;
  distance: number;
  /** Vertical field of view in degrees. */
  fov: number;
  target: Vector3;
}

export function createPose(): OrbitPose {
  return { azimuth: 0, elevation: 0, distance: 1, fov: 22, target: new Vector3() };
}

export function poseFromFit(fit: CameraPose, out: OrbitPose = createPose()): OrbitPose {
  out.azimuth = fit.azimuth;
  out.elevation = fit.elevation;
  out.distance = fit.distance;
  out.fov = fit.fov;
  out.target.copy(fit.target);
  return out;
}

export function copyPose(from: OrbitPose, out: OrbitPose): OrbitPose {
  out.azimuth = from.azimuth;
  out.elevation = from.elevation;
  out.distance = from.distance;
  out.fov = from.fov;
  out.target.copy(from.target);
  return out;
}

/** Linear blend of two poses (angles never wrap: poses of one scene stay within half a turn). */
export function lerpPose(from: OrbitPose, to: OrbitPose, t: number, out: OrbitPose): OrbitPose {
  out.azimuth = MathUtils.lerp(from.azimuth, to.azimuth, t);
  out.elevation = MathUtils.lerp(from.elevation, to.elevation, t);
  out.distance = MathUtils.lerp(from.distance, to.distance, t);
  out.fov = MathUtils.lerp(from.fov, to.fov, t);
  out.target.lerpVectors(from.target, to.target, t);
  return out;
}

/** One critically damped value (explode amount, a fade) with its velocity. */
export interface Spring {
  value: number;
  velocity: number;
}

/** Steps a spring toward `goal` (same curve as OrbitRig); returns the new value. */
export function stepSpring(spring: Spring, goal: number, smoothTime: number, delta: number): number {
  const omega = 2 / Math.max(smoothTime, 1e-3);
  const x = omega * delta;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = spring.value - goal;
  const temp = (spring.velocity + omega * change) * delta;
  spring.velocity = (spring.velocity - omega * temp) * decay;
  spring.value = goal + (change + temp) * decay;
  return spring.value;
}

const CHANNELS = 7;
/** Below these differences (radians, metres, degrees) a channel counts as arrived. */
const SETTLE = [1e-4, 1e-4, 2e-5, 2e-3, 2e-5, 2e-5, 2e-5] as const;
/** Near and far planes around the subject, as multiples of its radius. */
const NEAR_RADII = 3;
const FAR_RADII = 6;
const MIN_NEAR_SHARE = 0.02;

function writeChannels(pose: OrbitPose, out: Float64Array) {
  out[0] = pose.azimuth;
  out[1] = pose.elevation;
  out[2] = pose.distance;
  out[3] = pose.fov;
  out[4] = pose.target.x;
  out[5] = pose.target.y;
  out[6] = pose.target.z;
}

export class OrbitRig {
  private readonly springs: Spring[] = Array.from({ length: CHANNELS }, () => ({ value: 0, velocity: 0 }));
  private readonly goals = new Float64Array(CHANNELS);
  private readonly values = new Float64Array(CHANNELS);
  private readonly target = new Vector3();

  get azimuth(): number {
    return this.springs[0].value;
  }

  /** Jumps to a pose (first frame, reduced motion). */
  snap(pose: OrbitPose) {
    writeChannels(pose, this.values);
    writeChannels(pose, this.goals);
    this.springs.forEach((spring, channel) => {
      spring.value = this.values[channel];
      spring.velocity = 0;
    });
  }

  setGoal(pose: OrbitPose) {
    writeChannels(pose, this.goals);
  }

  /** Moves every channel toward its goal; returns true while anything still moves. */
  step(delta: number, smoothTime: number): boolean {
    let isMoving = false;
    for (let channel = 0; channel < CHANNELS; channel += 1) {
      const spring = this.springs[channel];
      const goal = this.goals[channel];
      stepSpring(spring, goal, smoothTime, delta);
      const threshold = SETTLE[channel];
      if (Math.abs(spring.value - goal) > threshold || Math.abs(spring.velocity) > threshold) isMoving = true;
    }
    return isMoving;
  }

  /** Places the camera; `radius` (of the subject) sets near and far planes tight around it. */
  apply(camera: PerspectiveCamera, radius: number) {
    const values = this.values;
    this.springs.forEach((spring, channel) => (values[channel] = spring.value));
    const azimuth = values[0];
    const elevation = values[1];
    const distance = values[2];
    const fov = values[3];
    this.target.set(values[4], values[5], values[6]);
    const horizontal = Math.cos(elevation) * distance;
    camera.position.set(
      this.target.x + Math.sin(azimuth) * horizontal,
      this.target.y + Math.sin(elevation) * distance,
      this.target.z + Math.cos(azimuth) * horizontal,
    );
    camera.near = Math.max(distance - radius * NEAR_RADII, distance * MIN_NEAR_SHARE);
    camera.far = distance + radius * FAR_RADII;
    camera.fov = fov;
    camera.lookAt(this.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
