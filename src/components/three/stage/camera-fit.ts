import { Box3, Mesh, Vector3, type BufferAttribute, type InterleavedBufferAttribute, type Object3D } from "three";

import type { ProductImageView } from "@/lib/product-images";

/**
 * Camera presets and framing. A view is a direction (azimuth, elevation), a lens and how much of
 * the frame the subject fills. The distance and aim are solved from the actual silhouette of the
 * model (a sample of its vertices), so any model of any size is framed the same way.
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

/** Most ground points added for the shadow skirt (keeps framing cheap on dense models). */
const MAX_SKIRT_POINTS = 1500;

/**
 * Adds the model's footprint on the ground (y = 0), spread outwards from its centre by `spread`,
 * so the soft contact shadow stays inside the frame. Projecting the real points (not the corners
 * of a bounding box) keeps the margin tight in oblique views.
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

interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function projectBounds(points: Float32Array, camera: { position: Vector3; right: Vector3; up: Vector3; forward: Vector3 }, tanHalf: number, aspect: number): Bounds {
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

/** Solves distance and aim so the points fill `preset.fill` of a frame with the given aspect. */
export function fitView(points: Float32Array, preset: ViewPreset, aspect: number): CameraPose {
  const azimuth = preset.azimuth * DEG;
  const elevation = preset.elevation * DEG;
  const { direction, forward, right, up } = viewBasis(azimuth, elevation);
  const tanHalf = Math.tan((preset.fov * DEG) / 2);
  const box = new Box3();
  for (let index = 0; index < points.length; index += 3) box.expandByPoint(new Vector3(points[index], points[index + 1], points[index + 2]));
  const target = box.getCenter(new Vector3());
  const radius = Math.max(box.getSize(new Vector3()).length() / 2, 1e-3);

  let distance = radius / Math.sin(Math.atan(tanHalf));
  for (let iteration = 0; iteration < 4; iteration += 1) {
    let low = radius * 0.2;
    let high = radius * 60;
    for (let step = 0; step < 32; step += 1) {
      const mid = (low + high) / 2;
      const position = target.clone().addScaledVector(direction, mid);
      const bounds = projectBounds(points, { position, right, up, forward }, tanHalf, aspect);
      const span = Math.max((bounds.maxX - bounds.minX) / 2, (bounds.maxY - bounds.minY) / 2);
      if (span > preset.fill) low = mid;
      else high = mid;
    }
    distance = high;
    const position = target.clone().addScaledVector(direction, distance);
    const bounds = projectBounds(points, { position, right, up, forward }, tanHalf, aspect);
    const shiftX = ((bounds.minX + bounds.maxX) / 2) * distance * tanHalf * aspect;
    const shiftY = ((bounds.minY + bounds.maxY) / 2 + (preset.lift ?? 0)) * distance * tanHalf;
    target.addScaledVector(right, shiftX).addScaledVector(up, shiftY);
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
