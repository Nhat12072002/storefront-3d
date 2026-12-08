import { BufferGeometry, Float32BufferAttribute } from "three";

import { sampleSuperellipse, type SampledRing, type SuperellipseShape } from "./superellipse";
import { addTangents } from "./tangents";

/**
 * Loft: a stack of superellipse rings joined into one smooth indexed mesh.
 *
 * Rings lie in the local XY plane at height `w` along +Z. Cups, cushions, case shells, dials and
 * buttons are all lofts, which gives them continuous normals across bevels (soft studio
 * highlights instead of faceted edges) and UVs measured in metres (so procedural textures keep
 * the same physical scale on every part).
 */

export interface LoftRow {
  shape: SuperellipseShape;
  /** Height of the ring along the local +Z axis, in metres. */
  w: number;
}

/**
 * - `loft`: u runs around each ring and v along the profile (good for spun metal and seams).
 * - `planar`: u, v are the ring's x, y (good for wood grain or linear brushing across a face).
 */
export type LoftUvMode = "loft" | "planar";

export interface LoftOptions {
  /** Points per ring. */
  segments: number;
  /** Join the last row back to the first (torus-like parts such as ear cushions). */
  closedProfile?: boolean;
  uv?: LoftUvMode;
  /**
   * Bends the finished surface before normals are computed (UVs keep their undeformed metres).
   * Receives and returns a point in loft space (x, y, w).
   */
  deform?: (x: number, y: number, w: number) => readonly [number, number, number];
}

const POLE_EPSILON = 1e-7;

function isPole(shape: SuperellipseShape): boolean {
  return shape.a < POLE_EPSILON && shape.b < POLE_EPSILON;
}

function profileLengths(rows: readonly LoftRow[], rings: readonly SampledRing[]): number[] {
  const lengths = [0];
  for (let index = 1; index < rows.length; index += 1) {
    const previous = rings[index - 1].points;
    const current = rings[index].points;
    const step = Math.hypot(current[0] - previous[0], current[1] - previous[1], rows[index].w - rows[index - 1].w);
    lengths.push(lengths[index - 1] + step);
  }
  return lengths;
}

function writeVertices(rows: readonly LoftRow[], rings: readonly SampledRing[], options: LoftOptions) {
  const columns = options.segments + 1;
  const positions = new Float32Array(rows.length * columns * 3);
  const uvs = new Float32Array(rows.length * columns * 2);
  const vLengths = profileLengths(rows, rings);
  rows.forEach((row, rowIndex) => {
    const ring = rings[rowIndex];
    for (let column = 0; column < columns; column += 1) {
      const vertex = rowIndex * columns + column;
      const x = ring.points[column * 2];
      const y = ring.points[column * 2 + 1];
      positions.set([x, y, row.w], vertex * 3);
      const isPlanar = options.uv === "planar";
      uvs.set(isPlanar ? [x, y] : [ring.lengths[column], vLengths[rowIndex]], vertex * 2);
    }
  });
  return { positions, uvs };
}

function writeIndices(rowCount: number, segments: number): number[] {
  const columns = segments + 1;
  const indices: number[] = [];
  for (let row = 0; row < rowCount - 1; row += 1) {
    for (let column = 0; column < segments; column += 1) {
      const a = row * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return indices;
}

function averageNormals(normals: Float32Array, first: number, second: number) {
  const x = normals[first * 3] + normals[second * 3];
  const y = normals[first * 3 + 1] + normals[second * 3 + 1];
  const z = normals[first * 3 + 2] + normals[second * 3 + 2];
  const length = Math.hypot(x, y, z) || 1;
  normals.set([x / length, y / length, z / length], first * 3);
  normals.set([x / length, y / length, z / length], second * 3);
}

/** Removes the shading seams at the duplicated column, the closed profile and the poles. */
function repairNormals(geometry: BufferGeometry, rows: readonly LoftRow[], options: LoftOptions) {
  const normals = geometry.getAttribute("normal").array as Float32Array;
  const columns = options.segments + 1;
  for (let row = 0; row < rows.length; row += 1) {
    averageNormals(normals, row * columns, row * columns + options.segments);
  }
  if (options.closedProfile) {
    for (let column = 0; column < columns; column += 1) {
      averageNormals(normals, column, (rows.length - 1) * columns + column);
    }
  }
  rows.forEach((row, rowIndex) => {
    if (!isPole(row.shape)) return;
    // Every pole vertex sits at the same point; give them the mean of their fan normals so the tip
    // of a dome (also a bent one) shades as one smooth point.
    const sum = [0, 0, 0];
    for (let column = 0; column < columns; column += 1) {
      const offset = (rowIndex * columns + column) * 3;
      sum[0] += normals[offset];
      sum[1] += normals[offset + 1];
      sum[2] += normals[offset + 2];
    }
    const length = Math.hypot(sum[0], sum[1], sum[2]) || 1;
    for (let column = 0; column < columns; column += 1) {
      normals.set([sum[0] / length, sum[1] / length, sum[2] / length], (rowIndex * columns + column) * 3);
    }
  });
}

function applyDeform(positions: Float32Array, deform: NonNullable<LoftOptions["deform"]>) {
  for (let offset = 0; offset < positions.length; offset += 3) {
    positions.set(deform(positions[offset], positions[offset + 1], positions[offset + 2]), offset);
  }
}

/** Builds the loft. Rows go from the back (low w) to the front so faces point outwards. */
export function buildLoft(rows: readonly LoftRow[], options: LoftOptions): BufferGeometry {
  const allRows = options.closedProfile ? [...rows, rows[0]] : [...rows];
  const rings = allRows.map((row) => sampleSuperellipse(row.shape, options.segments));
  const { positions, uvs } = writeVertices(allRows, rings, options);
  if (options.deform) applyDeform(positions, options.deform);

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(writeIndices(allRows.length, options.segments));
  geometry.computeVertexNormals();
  repairNormals(geometry, allRows, options);
  addTangents(geometry);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
