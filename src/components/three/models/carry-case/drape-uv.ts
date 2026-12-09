import { Float32BufferAttribute, type BufferAttribute, type BufferGeometry, type InterleavedBufferAttribute } from "three";

import { addTangents } from "../../geometry/tangents";

/**
 * UVs of the nylon cover on a shell loft (rows of `segments + 1` vertices in loft space: x, y
 * across, w along the profile; rings counter-clockwise).
 *
 * The cover of a moulded case is one sheet pressed over each half: its weave runs straight across
 * the flat face and carries on, unbroken, over the round-over and down the wall. Loft UVs (u round
 * each ring) instead show a seam where u wraps and spin the weave into circles on the face.
 *
 * Face rows keep their x, y. Every other vertex is unfolded from the face's edge ring: the edge
 * point plus its outward normal times the distance walked along the profile. The weave stretches a
 * little round tight corners, as a pressed sheet does, but never breaks.
 */
export interface DrapeSpec {
  /** Points per ring (the loft's `segments`). */
  segments: number;
  /** Row where the flat face meets the round-over. */
  edgeRow: number;
  /** Direction of the wall from the edge row: +1 towards later rows, −1 towards earlier ones. */
  wallDirection: 1 | -1;
}

type Positions = BufferAttribute | InterleavedBufferAttribute;

/** Outward normal of the edge ring at a column, from its neighbours (the ring wraps). */
function edgeNormal(positions: Positions, rowStart: number, column: number, segments: number): [number, number] {
  const previous = rowStart + (column === 0 ? segments - 1 : column - 1);
  const next = rowStart + (column === segments ? 1 : column + 1);
  const tx = positions.getX(next) - positions.getX(previous);
  const ty = positions.getY(next) - positions.getY(previous);
  const length = Math.hypot(tx, ty);
  return length > 0 ? [ty / length, -tx / length] : [0, 0];
}

export function drapeShellUvs(geometry: BufferGeometry, spec: DrapeSpec): BufferGeometry {
  const positions = geometry.getAttribute("position");
  const columns = spec.segments + 1;
  const rows = Math.round(positions.count / columns);
  const uvs = new Float32Array(positions.count * 2);
  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < rows; row += 1) {
      if ((row - spec.edgeRow) * spec.wallDirection > 0) continue;
      const vertex = row * columns + column;
      uvs[vertex * 2] = positions.getX(vertex);
      uvs[vertex * 2 + 1] = positions.getY(vertex);
    }
    const edge = spec.edgeRow * columns + column;
    const [nx, ny] = edgeNormal(positions, spec.edgeRow * columns, column, spec.segments);
    let walked = 0;
    for (let row = spec.edgeRow + spec.wallDirection; row >= 0 && row < rows; row += spec.wallDirection) {
      const vertex = row * columns + column;
      const previous = vertex - spec.wallDirection * columns;
      walked += Math.hypot(
        positions.getX(vertex) - positions.getX(previous),
        positions.getY(vertex) - positions.getY(previous),
        positions.getZ(vertex) - positions.getZ(previous),
      );
      uvs[vertex * 2] = positions.getX(edge) + nx * walked;
      uvs[vertex * 2 + 1] = positions.getY(edge) + ny * walked;
    }
  }
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  return addTangents(geometry);
}

/**
 * Stretches u (metres round a closed loft) by under half a tile so every ring holds a whole number
 * of weave tiles: the pattern then meets itself where u wraps instead of showing a seam.
 */
export function wrapWeave(geometry: BufferGeometry, tileMetres: number): BufferGeometry {
  const uv = geometry.getAttribute("uv");
  let perimeter = 0;
  for (let vertex = 0; vertex < uv.count; vertex += 1) perimeter = Math.max(perimeter, uv.getX(vertex));
  if (perimeter <= 0) return geometry;
  const stretch = (Math.max(1, Math.round(perimeter / tileMetres)) * tileMetres) / perimeter;
  for (let vertex = 0; vertex < uv.count; vertex += 1) uv.setX(vertex, uv.getX(vertex) * stretch);
  uv.needsUpdate = true;
  return addTangents(geometry);
}
