import { Vector3 } from "three";

import { fitView, withGroundMargin, withShadowOutline, type CameraPose, type ViewPreset } from "../stage/camera-fit";
import { framingPoints, GROUND_MARGIN } from "../stage/frame-model";
import { shadowOutline } from "../stage/shadow-extent";

/**
 * Framing of One turn. Two framings are blended:
 *
 * - the poster: exactly what frameModel gives the hero still (same sample, preset and aspect), so
 *   the turn starts and ends on the picture the store already shows;
 * - the turn framing: the model swept once round the vertical axis through the centre of its
 *   footprint, as a cylinder of its widest reach, with the ground margin and a ring as wide as the
 *   farthest reach of its contact shadow. A sweep looks the same from every azimuth, so its fit has
 *   one distance all the way round and the product never breathes as it turns: it keeps its size
 *   and stays inside the fill at every angle.
 *
 * The turn fit depends on the elevation only. It is solved at azimuth 0 per whole degree of
 * elevation on first use (the stops span 12° to 30°: at most 19 solves) and turned to the camera's
 * azimuth, with linear interpolation between degrees. Solving never happens twice for a degree, so
 * a scrub costs a few vector operations a frame.
 */

const DEG = Math.PI / 180;
/** Points on each ring of the sweep: one every 5°, finer than any silhouette change of a cylinder. */
const SWEEP_SEGMENTS = 72;
/** Near and far planes around the subject, as fitView sets them (multiples of its radius). */
const NEAR_RADII = 3;
const FAR_RADII = 6;
const MIN_NEAR_SHARE = 0.02;

/** A solved turn fit at azimuth 0: the distance and where the aim sits relative to the axis. */
interface TurnFit {
  distance: number;
  /** Target minus the axis point on the ground, at azimuth 0 (turned with the camera). */
  offset: Vector3;
}

export interface TurnFraming {
  readonly hero: ViewPreset;
  readonly aspect: number;
  /** Camera pose of the hero still. */
  readonly poster: CameraPose;
  /** The turn axis where it meets the ground (centre of the model's footprint). */
  readonly axis: Vector3;
  /** The swept framing sample (subject with its ground margin, then the shadow ring). */
  readonly sweep: Float32Array;
  /** Radius of the swept subject: sets the near and far planes. */
  readonly reach: number;
  readonly fits: Map<number, TurnFit>;
}

function pushRing(target: number[], centerX: number, centerZ: number, y: number, radius: number) {
  for (let segment = 0; segment < SWEEP_SEGMENTS; segment += 1) {
    const angle = (segment / SWEEP_SEGMENTS) * Math.PI * 2;
    target.push(centerX + Math.sin(angle) * radius, y, centerZ + Math.cos(angle) * radius);
  }
}

/**
 * Prepares both framings of a model from its world-space sample (collectFitPoints) and the stage
 * radius (pointsRadius of the same sample, as the still renderer measures it).
 */
export function createTurnFraming(points: Float32Array, radius: number, hero: ViewPreset, aspect: number): TurnFraming {
  const poster = fitView(framingPoints(points, radius), hero, aspect);

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let index = 0; index < points.length; index += 3) {
    minX = Math.min(minX, points[index]);
    maxX = Math.max(maxX, points[index]);
    minY = Math.min(minY, points[index + 1]);
    maxY = Math.max(maxY, points[index + 1]);
    minZ = Math.min(minZ, points[index + 2]);
    maxZ = Math.max(maxZ, points[index + 2]);
  }
  if (!Number.isFinite(minX)) {
    minX = maxX = minY = maxY = minZ = maxZ = 0;
  }
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;

  let sweepRadius = 0;
  for (let index = 0; index < points.length; index += 3) {
    sweepRadius = Math.max(sweepRadius, Math.hypot(points[index] - centerX, points[index + 2] - centerZ));
  }
  const cylinder: number[] = [];
  pushRing(cylinder, centerX, centerZ, minY, sweepRadius);
  pushRing(cylinder, centerX, centerZ, maxY, sweepRadius);
  const subject = withGroundMargin(new Float32Array(cylinder), GROUND_MARGIN);

  // The shadow turns with the product: keep the farthest point of its outline in frame all round.
  const outline = shadowOutline(points, radius);
  let shadowRadius = 0;
  for (let index = 0; index < outline.length; index += 3) {
    shadowRadius = Math.max(shadowRadius, Math.hypot(outline[index] - centerX, outline[index + 2] - centerZ));
  }
  const ring: number[] = [];
  if (shadowRadius > 0) pushRing(ring, centerX, centerZ, 0, shadowRadius);
  const sweep = withShadowOutline(subject, new Float32Array(ring));

  const reach = Math.max(Math.hypot(sweepRadius, (maxY - minY) / 2), 1e-3);
  return { hero, aspect, poster, axis: new Vector3(centerX, 0, centerZ), sweep, reach, fits: new Map() };
}

function turnFit(framing: TurnFraming, elevation: number): TurnFit {
  const cached = framing.fits.get(elevation);
  if (cached) return cached;
  const pose = fitView(framing.sweep, { ...framing.hero, azimuth: 0, elevation }, framing.aspect);
  const fit = { distance: pose.distance, offset: pose.target.clone().sub(framing.axis) };
  framing.fits.set(elevation, fit);
  return fit;
}

const scratchOffset = new Vector3();
const scratchTarget = new Vector3();

/**
 * The camera pose at an azimuth and elevation (degrees, absolute: the hero azimuth plus θ),
 * blended between the turn framing (posterWeight 0) and the poster (1). Writes into `out`.
 */
export function turnPose(framing: TurnFraming, azimuthDeg: number, elevationDeg: number, posterWeight: number, out: CameraPose): CameraPose {
  const low = Math.floor(elevationDeg);
  const share = elevationDeg - low;
  const below = turnFit(framing, low);
  const above = share > 0 ? turnFit(framing, low + 1) : below;

  const azimuth = azimuthDeg * DEG;
  const elevation = elevationDeg * DEG;
  const cos = Math.cos(azimuth);
  const sin = Math.sin(azimuth);
  scratchOffset.lerpVectors(below.offset, above.offset, share);
  // The fit was solved looking from azimuth 0: turn its aim round the axis with the camera.
  scratchTarget.set(
    framing.axis.x + scratchOffset.x * cos + scratchOffset.z * sin,
    framing.axis.y + scratchOffset.y,
    framing.axis.z - scratchOffset.x * sin + scratchOffset.z * cos,
  );
  const turnDistance = below.distance + (above.distance - below.distance) * share;

  const weight = Math.min(Math.max(posterWeight, 0), 1);
  const distance = turnDistance + (framing.poster.distance - turnDistance) * weight;
  out.target.lerpVectors(scratchTarget, framing.poster.target, weight);
  out.position.set(
    out.target.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
    out.target.y + Math.sin(elevation) * distance,
    out.target.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
  );
  out.azimuth = azimuth;
  out.elevation = elevation;
  out.distance = distance;
  out.fov = framing.hero.fov;
  const near = Math.max(distance - framing.reach * NEAR_RADII, distance * MIN_NEAR_SHARE);
  const far = distance + framing.reach * FAR_RADII;
  out.near = near + (framing.poster.near - near) * weight;
  out.far = far + (framing.poster.far - far) * weight;
  return out;
}

/** An empty pose to write turnPose into (one per rig: no allocation per frame). */
export function createTurnPose(): CameraPose {
  return { position: new Vector3(), target: new Vector3(), fov: 22, near: 0.01, far: 20, distance: 1, azimuth: 0, elevation: 0 };
}
