import { Box3, Mesh, Sphere, Vector3, type BufferAttribute, type InterleavedBufferAttribute, type Object3D } from "three";

import type { ProductImageView } from "@/lib/product-images";

/**
 * Camera presets and framing. A view is a direction (azimuth, elevation), a lens and how much of
 * the frame the subject fills. The distance and aim are solved from the actual silhouette of the
 * model (a sample of its vertices), so any model of any size is framed the same way. A sample may
 * also carry the outline of the model's contact shadow (withShadowOutline): the subject keeps its
 * fill, and the shadow is kept inside the frame, so it always fades out within the picture.
 */

export interface ViewPreset {
  /** Degrees around +Y; 0 = front (+Z), 90 = the product's right side (+X). */
  azimuth: number;
  /** Degrees above the horizon. */
  elevation: number;
  /** Half-span of the subject in normalised device coordinates on its tighter axis (1 = edge to edge). */
  fill: number;
  /** Vertical field of view in degrees (long lenses flatten perspective like product photography). */
  fov: number;
  /** Frame only the model's `detail-focus` object (the rest may bleed off the frame). */
  focusDetail?: boolean;
  /** Vertical aim offset as a share of the frame height (+ moves the subject down). */
  lift?: number;
}

export const DEFAULT_VIEW_PRESETS: Record<ProductImageView, ViewPreset> = {
  hero: { azimuth: 24, elevation: 9, fill: 0.84, fov: 22 },
  angle: { azimuth: 54, elevation: 22, fill: 0.82, fov: 22 },
  side: { azimuth: 90, elevation: 3, fill: 0.8, fov: 22 },
  detail: { azimuth: 62, elevation: 16, fill: 0.92, fov: 18, focusDetail: true },
};

export type ViewPresetOverrides = Partial<Record<ProductImageView, Partial<ViewPreset>>>;

export function resolveViewPreset(view: ProductImageView, overrides?: ViewPresetOverrides): ViewPreset {
  return { ...DEFAULT_VIEW_PRESETS[view], ...overrides?.[view] };
}

export interface CameraPose {
  position: Vector3;
  target: Vector3;
  fov: number;
  near: number;
  far: number;
  distance: number;
  azimuth: number;
  elevation: number;
}

/** Name of the invisible object a model places around its most interesting detail. */
export const DETAIL_FOCUS_NAME = "detail-focus";
const MAX_POINTS_PER_MESH = 480;
const DEG = Math.PI / 180;

function pushSampledPositions(mesh: Mesh, points: number[]) {
  const attribute = mesh.geometry.getAttribute("position") as BufferAttribute | InterleavedBufferAttribute | undefined;
  if (!attribute) return;
  const step = Math.max(1, Math.ceil(attribute.count / MAX_POINTS_PER_MESH));
  const vertex = new Vector3();
  for (let index = 0; index < attribute.count; index += step) {
    vertex.fromBufferAttribute(attribute, index).applyMatrix4(mesh.matrixWorld);
    points.push(vertex.x, vertex.y, vertex.z);
  }
}

/** World-space sample of the visible geometry under `root`, for framing. */
export function collectFitPoints(root: Object3D): Float32Array {
  root.updateWorldMatrix(true, true);
  const points: number[] = [];
  root.traverseVisible((object) => {
    if (object.userData.excludeFromFit) return;
    if (object instanceof Mesh) pushSampledPositions(object, points);
  });
  return new Float32Array(points);
}

/** Bounding-sphere radius of a sample of points (half the diagonal of their bounding box), metres. */
export function pointsRadius(points: Float32Array): number {
  const box = new Box3();
  const point = new Vector3();
  for (let index = 0; index < points.length; index += 3) box.expandByPoint(point.set(points[index], points[index + 1], points[index + 2]));
  return box.isEmpty() ? 0 : box.getBoundingSphere(new Sphere()).radius;
}

/** Corners of the detail-focus box (world space), or null when the model defines none. */
export function collectDetailPoints(root: Object3D): Float32Array | null {
  const focus = root.getObjectByName(DETAIL_FOCUS_NAME);
  if (!focus) return null;
  focus.updateWorldMatrix(true, false);
  const box = new Box3().setFromObject(focus, true);
  if (box.isEmpty()) return null;
  // A focus box around a part that rests on the table reaches below it; framing that empty space
  // would aim the camera under the product and leave the lower half of the picture blank.
  box.min.y = Math.min(Math.max(box.min.y, 0), box.max.y);
  const points: number[] = [];
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) points.push(x, y, z);
  return new Float32Array(points);
}

/** Most ground points added for the ground skirt (keeps framing cheap on dense models). */
const MAX_SKIRT_POINTS = 1500;

/**
 * Adds the model's footprint on the ground (y = 0), spread outwards from its centre by `spread`:
 * the room around the product's base that counts as part of the subject, so the base never sits
 * on the edge of the fill. Projecting the real points (not the corners of a bounding box) keeps
 * the margin tight in oblique views. (The shadow itself is kept in frame by withShadowOutline.)
 */
export function withGroundMargin(points: Float32Array, spread: number): Float32Array {
  const count = points.length / 3;
  if (count === 0) return points;
  let centerX = 0;
  let centerZ = 0;
  for (let index = 0; index < points.length; index += 3) {
    centerX += points[index];
    centerZ += points[index + 2];
  }
  centerX /= count;
  centerZ /= count;
  const step = Math.max(1, Math.ceil(count / MAX_SKIRT_POINTS));
  const skirt: number[] = [];
  for (let index = 0; index < count; index += step) {
    const x = points[index * 3];
    const z = points[index * 3 + 2];
    skirt.push(centerX + (x - centerX) * (1 + spread), 0, centerZ + (z - centerZ) * (1 + spread));
  }
  const result = new Float32Array(points.length + skirt.length);
  result.set(points);
  result.set(skirt, points.length);
  return result;
}

/**
 * How far from the centre of the frame the outline of the contact shadow may reach, in normalised
 * device coordinates (1 = the edge): the last 2% of the frame on every side stays clear of it,
 * 32 px of a 1600 px still.
 */
export const SHADOW_FRAME_LIMIT = 0.96;

/** Framing samples made by withShadowOutline, with the index of their first outline coordinate. */
const outlineStarts = new WeakMap<Float32Array, number>();

/**
 * Appends the outline of the contact shadow (ground points, see shadowOutline) to a framing sample.
 * fitView holds those points inside SHADOW_FRAME_LIMIT rather than the view's fill: the subject is
 * framed exactly as before, and only moves or shrinks when its shadow would otherwise leave the
 * picture. The returned array is an ordinary sample to every other reader.
 */
export function withShadowOutline(points: Float32Array, outline: Float32Array): Float32Array {
  const result = new Float32Array(points.length + outline.length);
  result.set(points);
  result.set(outline, points.length);
  outlineStarts.set(result, points.length);
  return result;
}

/** Extent of a set of points on screen, in normalised device coordinates. */
export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface ViewCamera {
  position: Vector3;
  right: Vector3;
  up: Vector3;
  forward: Vector3;
}

function projectBounds(points: Float32Array, camera: ViewCamera, tanHalf: number, aspect: number): Bounds {
  const bounds: Bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const relative = new Vector3();
  for (let index = 0; index < points.length; index += 3) {
    relative.set(points[index], points[index + 1], points[index + 2]).sub(camera.position);
    const depth = Math.max(relative.dot(camera.forward), 1e-4);
    const x = relative.dot(camera.right) / (depth * tanHalf * aspect);
    const y = relative.dot(camera.up) / (depth * tanHalf);
    bounds.minX = Math.min(bounds.minX, x);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxY = Math.max(bounds.maxY, y);
  }
  return bounds;
}

function viewBasis(azimuth: number, elevation: number) {
  const direction = new Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
  const forward = direction.clone().negate();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  return { direction, forward, right, up };
}

/**
 * Where the frame's centre should sit on one axis, as an offset from where it is (normalised
 * device coordinates), or null when no offset works at this distance. The subject spans at most
 * `fill` either side of its preferred centre (`-lift`); the shadow outline stays within `limit`
 * of the frame's centre. The subject keeps its preferred place unless the shadow needs the room.
 */
function axisShift(subjectMin: number, subjectMax: number, outlineMin: number, outlineMax: number, fill: number, lift: number): number | null {
  let low = subjectMax - fill + lift;
  let high = subjectMin + fill + lift;
  if (outlineMin <= outlineMax) {
    low = Math.max(low, outlineMax - SHADOW_FRAME_LIMIT);
    high = Math.min(high, outlineMin + SHADOW_FRAME_LIMIT);
  }
  if (low > high + 1e-9) return null;
  const preferred = (subjectMin + subjectMax) / 2 + lift;
  return Math.min(Math.max(preferred, low), Math.max(low, high));
}

/** Rounds of distance search and re-aiming; the aim moves less each round. */
const FIT_ROUNDS = 5;

/**
 * Solves distance and aim so the points fill `preset.fill` of a frame with the given aspect (and a
 * shadow outline carried by the sample stays inside SHADOW_FRAME_LIMIT).
 */
export function fitView(points: Float32Array, preset: ViewPreset, aspect: number): CameraPose {
  const split = outlineStarts.get(points) ?? points.length;
  const subject = points.subarray(0, split);
  const outline = points.subarray(split);
  const azimuth = preset.azimuth * DEG;
  const elevation = preset.elevation * DEG;
  const { direction, forward, right, up } = viewBasis(azimuth, elevation);
  const tanHalf = Math.tan((preset.fov * DEG) / 2);
  const lift = preset.lift ?? 0;
  const box = new Box3();
  for (let index = 0; index < subject.length; index += 3) box.expandByPoint(new Vector3(subject[index], subject[index + 1], subject[index + 2]));
  const target = box.getCenter(new Vector3());
  const radius = Math.max(box.getSize(new Vector3()).length() / 2, 1e-3);
  const camera: ViewCamera = { position: new Vector3(), right, up, forward };

  /** Offset of the frame's centre that fits everything from `distance`, or null if nothing does. */
  const placement = (distance: number): { x: number; y: number } | null => {
    camera.position.copy(target).addScaledVector(direction, distance);
    const body = projectBounds(subject, camera, tanHalf, aspect);
    const shadow = projectBounds(outline, camera, tanHalf, aspect);
    const x = axisShift(body.minX, body.maxX, shadow.minX, shadow.maxX, preset.fill, 0);
    const y = axisShift(body.minY, body.maxY, shadow.minY, shadow.maxY, preset.fill, lift);
    return x === null || y === null ? null : { x, y };
  };

  let distance = radius / Math.sin(Math.atan(tanHalf));
  for (let round = 0; round < FIT_ROUNDS; round += 1) {
    let low = radius * 0.2;
    let high = radius * 60;
    for (let step = 0; step < 32; step += 1) {
      const mid = (low + high) / 2;
      if (placement(mid)) high = mid;
      else low = mid;
    }
    distance = high;
    const shift = placement(distance);
    if (!shift) break;
    target.addScaledVector(right, shift.x * distance * tanHalf * aspect).addScaledVector(up, shift.y * distance * tanHalf);
  }

  const position = target.clone().addScaledVector(direction, distance);
  return {
    position,
    target,
    fov: preset.fov,
    near: Math.max(distance - radius * 3, distance * 0.02),
    far: distance + radius * 6,
    distance,
    azimuth,
    elevation,
  };
}

/** Extent of world-space points on screen from a solved pose (normalised device coordinates). */
export function projectExtent(points: Float32Array, pose: CameraPose, aspect: number): Bounds {
  const { forward, right, up } = viewBasis(pose.azimuth, pose.elevation);
  return projectBounds(points, { position: pose.position, right, up, forward }, Math.tan((pose.fov * DEG) / 2), aspect);
}
