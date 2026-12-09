import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Assembly helpers for models built from many small parts: place a part, copy it to several
 * places, and merge everything that shares a material into one geometry (one draw call).
 * Every helper frees the geometries it consumes.
 */

export type Triple = readonly [number, number, number];

/** Joins parts that share a material into one geometry (one draw call) and frees the parts. */
export function mergeParts(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  merged.computeBoundingSphere();
  return merged;
}

function placement(position: Triple, rotation: Triple): Matrix4 {
  const quaternion = new Quaternion().setFromEuler(new Euler(rotation[0], rotation[1], rotation[2]));
  return new Matrix4().compose(new Vector3(position[0], position[1], position[2]), quaternion, new Vector3(1, 1, 1));
}

/** Moves `geometry` itself into place (rotation in radians, XYZ order) and returns it. */
export function moved(geometry: BufferGeometry, position: Triple, rotation: Triple = [0, 0, 0]): BufferGeometry {
  return geometry.applyMatrix4(placement(position, rotation));
}

/** A copy of `geometry` moved into place (for merging many placed parts into one mesh). */
export function placed(geometry: BufferGeometry, position: Triple, rotation: Triple = [0, 0, 0]): BufferGeometry {
  return geometry.clone().applyMatrix4(placement(position, rotation));
}

/** Same geometry copied to many places, merged; the source is freed. */
export function scatter(geometry: BufferGeometry, positions: ReadonlyArray<Triple>, rotation?: Triple): BufferGeometry {
  const merged = mergeParts(positions.map((position) => placed(geometry, position, rotation)));
  geometry.dispose();
  return merged;
}

/** Geometry merged per material group; empty groups are simply absent. */
export interface GeometryGroups<G extends string> {
  get(name: G): BufferGeometry | undefined;
  dispose(): void;
}

export function groupGeometries<G extends string>(parts: Record<G, BufferGeometry[]>): GeometryGroups<G> {
  const merged = new Map<G, BufferGeometry>();
  for (const name of Object.keys(parts) as G[]) {
    const list = parts[name];
    if (list.length > 0) merged.set(name, list.length === 1 ? list[0] : mergeParts(list));
  }
  return { get: (name) => merged.get(name), dispose: () => merged.forEach((geometry) => geometry.dispose()) };
}
