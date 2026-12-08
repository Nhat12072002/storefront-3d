import { BufferGeometry, Float32BufferAttribute } from "three";

import { addTangents } from "../../geometry/tangents";
import { DEFAULT_CORNER_STEPS, insetOutline, sampleRectOutline, scaleOutline, type RectOutline, type SampledOutline } from "./rect-outline";

/**
 * Loft of rounded-rectangle rings along +Z: cabinets, cases, end caps and grille frames.
 *
 * Normals are analytic rather than averaged from triangles: each vertex combines the outline's
 * own normal with the direction the profile travels there, so long flat panels and tight edge
 * radii shade without facets. Two rings at the same place make a crisp crease (one-sided
 * normals on both sides of it).
 *
 * UV modes, all in metres so procedural textures keep their physical scale:
 * - `around`: v follows the outline and u the profile, so wood grain wraps round the box the way
 *   a veneer is laid (up one side, across the top, down the other side);
 * - `along`: u follows the outline and v the profile (fabric, brushed metal along the loft axis);
 * - `planar`: u, v are x, y (faces seen straight on).
 */
export interface RectRing {
  outline: RectOutline;
  /** Position along the loft axis, metres. */
  z: number;
}

export type RectUvMode = "around" | "along" | "planar";

export interface RectLoftOptions {
  uv: RectUvMode;
  cornerSteps?: number;
}

const COINCIDENT = 1e-9;

function sameRing(first: RectRing, second: RectRing): boolean {
  const a = first.outline;
  const b = second.outline;
  return (
    Math.abs(first.z - second.z) < COINCIDENT &&
    Math.abs(a.halfWidth - b.halfWidth) < COINCIDENT &&
    Math.abs(a.halfHeight - b.halfHeight) < COINCIDENT &&
    Math.abs(a.radius - b.radius) < COINCIDENT
  );
}

/** Index of the neighbouring ring used for the profile direction (skips a crease twin). */
function neighbour(rings: readonly RectRing[], index: number, step: -1 | 1): number {
  const other = index + step;
  if (other < 0 || other >= rings.length || sameRing(rings[other], rings[index])) return index;
  return other;
}

function writeNormals(rings: readonly RectRing[], samples: readonly SampledOutline[], normals: Float32Array) {
  const columns = samples[0].count;
  rings.forEach((ring, row) => {
    const previous = neighbour(rings, row, -1);
    const next = neighbour(rings, row, 1);
    for (let column = 0; column < columns; column += 1) {
      const nx = samples[row].nx[column];
      const ny = samples[row].ny[column];
      const dx = samples[next].x[column] - samples[previous].x[column];
      const dy = samples[next].y[column] - samples[previous].y[column];
      const dz = rings[next].z - rings[previous].z;
      // Outline tangent × profile direction: the normal lies in the plane of the outline normal and +Z.
      let x = nx * dz;
      let y = ny * dz;
      let z = -(nx * dx + ny * dy);
      const length = Math.hypot(x, y, z);
      if (length < COINCIDENT) [x, y, z] = [nx, ny, 0];
      else [x, y, z] = [x / length, y / length, z / length];
      normals.set([x, y, z], (row * columns + column) * 3);
    }
  });
}

function writeUvs(rings: readonly RectRing[], samples: readonly SampledOutline[], mode: RectUvMode, uvs: Float32Array) {
  const columns = samples[0].count;
  const profile = new Float64Array(columns);
  rings.forEach((ring, row) => {
    const sample = samples[row];
    for (let column = 0; column < columns; column += 1) {
      if (row > 0) {
        const before = samples[row - 1];
        profile[column] += Math.hypot(sample.x[column] - before.x[column], sample.y[column] - before.y[column], ring.z - rings[row - 1].z);
      }
      const offset = (row * columns + column) * 2;
      if (mode === "planar") uvs.set([sample.x[column], sample.y[column]], offset);
      else if (mode === "around") uvs.set([profile[column], sample.s[column]], offset);
      else uvs.set([sample.s[column], profile[column]], offset);
    }
  });
}

function writeIndices(rows: number, columns: number): number[] {
  const indices: number[] = [];
  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const a = row * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return indices;
}

/** Builds the loft. Rings run from the back (low z) to the front so the faces point outwards. */
export function buildRectLoft(rings: readonly RectRing[], options: RectLoftOptions): BufferGeometry {
  const cornerSteps = options.cornerSteps ?? DEFAULT_CORNER_STEPS;
  const samples = rings.map((ring) => sampleRectOutline(ring.outline, cornerSteps));
  const columns = samples[0].count;
  const positions = new Float32Array(rings.length * columns * 3);
  rings.forEach((ring, row) => {
    for (let column = 0; column < columns; column += 1) {
      positions.set([samples[row].x[column], samples[row].y[column], ring.z], (row * columns + column) * 3);
    }
  });
  const normals = new Float32Array(positions.length);
  const uvs = new Float32Array(rings.length * columns * 2);
  writeNormals(rings, samples, normals);
  writeUvs(rings, samples, options.uv, uvs);

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(writeIndices(rings.length, columns));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return addTangents(geometry);
}

// ───────────────────────────── Profile pieces ─────────────────────────────

const QUARTER_TURN = Math.PI / 2;
const DEFAULT_ROUND_STEPS = 6;
const DEFAULT_CAP_RINGS = 5;

/** Back face edge → side wall: a quarter round of `radius` starting at the back face (z = `back`). */
export function backRoundOver(outline: RectOutline, back: number, radius: number, steps = DEFAULT_ROUND_STEPS): RectRing[] {
  const rings: RectRing[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const angle = (step / steps) * QUARTER_TURN;
    rings.push({ outline: insetOutline(outline, radius * (1 - Math.sin(angle))), z: back + radius * (1 - Math.cos(angle)) });
  }
  return rings;
}

/** Side wall → front face edge: a quarter round of `radius` ending at the front face (z = `front`). */
export function frontRoundOver(outline: RectOutline, front: number, radius: number, steps = DEFAULT_ROUND_STEPS): RectRing[] {
  const rings: RectRing[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const angle = (step / steps) * QUARTER_TURN;
    rings.push({ outline: insetOutline(outline, radius * (1 - Math.cos(angle))), z: front - radius + radius * Math.sin(angle) });
  }
  return rings;
}

/** Flat face closing the loft at `z`: rings shrinking to the centre (front) or growing from it (back). */
export function capRings(outline: RectOutline, z: number, facing: "front" | "back", count = DEFAULT_CAP_RINGS): RectRing[] {
  const rings: RectRing[] = [];
  for (let ring = 1; ring <= count; ring += 1) {
    rings.push({ outline: scaleOutline(outline, 1 - ring / count), z });
  }
  return facing === "front" ? rings : rings.reverse();
}

/**
 * Rounded slab of a rounded-rectangle outline from `back` to `front`, with its own edge radii and
 * flat caps: feet, plates, grille frames, end caps.
 */
export interface RectSlabSpec {
  outline: RectOutline;
  back: number;
  front: number;
  backRadius: number;
  frontRadius: number;
  uv?: RectUvMode;
  cornerSteps?: number;
}

export function buildRectSlab(spec: RectSlabSpec): BufferGeometry {
  const backRadius = Math.min(spec.backRadius, (spec.front - spec.back) / 2);
  const frontRadius = Math.min(spec.frontRadius, (spec.front - spec.back) / 2);
  const rings: RectRing[] = [
    ...capRings(insetOutline(spec.outline, backRadius), spec.back, "back"),
    ...backRoundOver(spec.outline, spec.back, backRadius),
    ...frontRoundOver(spec.outline, spec.front, frontRadius),
    ...capRings(insetOutline(spec.outline, frontRadius), spec.front, "front"),
  ];
  return buildRectLoft(rings, { uv: spec.uv ?? "planar", cornerSteps: spec.cornerSteps });
}
