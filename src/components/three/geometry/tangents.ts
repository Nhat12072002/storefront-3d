import { Vector3, type BufferGeometry } from "three";

const UP = new Vector3(0, 1, 0);
const RIGHT = new Vector3(1, 0, 0);
const MIN_LENGTH_SQ = 1e-12;

/**
 * Adds per-vertex tangents (from the metre UVs) so brushed metal and normal-mapped leather shade
 * smoothly across curved parts. Without them three.js derives a tangent frame per triangle from
 * screen-space derivatives, which shows as facets on anisotropic metal. Vertices where the UVs
 * collapse (poles, closed rings) get any tangent perpendicular to their normal instead of zero,
 * which would turn into NaN in the shader.
 */
export function addTangents<T extends BufferGeometry>(geometry: T): T {
  const hasInputs = geometry.index !== null && ["position", "normal", "uv"].every((name) => geometry.hasAttribute(name));
  if (!hasInputs) return geometry;
  geometry.computeTangents();
  const tangents = geometry.getAttribute("tangent");
  const normals = geometry.getAttribute("normal");
  const tangent = new Vector3();
  const normal = new Vector3();
  for (let index = 0; index < tangents.count; index += 1) {
    tangent.set(tangents.getX(index), tangents.getY(index), tangents.getZ(index));
    if (Number.isFinite(tangent.x) && tangent.lengthSq() > MIN_LENGTH_SQ) continue;
    normal.fromBufferAttribute(normals, index);
    tangent.crossVectors(Math.abs(normal.y) < 0.9 ? UP : RIGHT, normal).normalize();
    tangents.setXYZW(index, tangent.x, tangent.y, tangent.z, 1);
  }
  return geometry;
}
