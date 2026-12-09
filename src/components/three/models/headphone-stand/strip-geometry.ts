import { BufferGeometry, Float32BufferAttribute } from "three";

import { addTangents } from "../../geometry/tangents";
import { bendRanges, pointAt, type PathPoint, type StripPath } from "./strip-path";
import { atEnd, END_STEPS, PART_CENTERS, PART_SAMPLES, QUARTER, SAMPLE_STRIDE, sampleSection, sectionAt, type SectionSpec } from "./strip-section";

export type { EndValue } from "./strip-section";

/**
 * A strip of rounded-rectangle section bent along a StripPath (see strip-path.ts for the frame):
 * the section's x runs across the width (+Z), its y across the thickness (along N).
 *
 * The section is built from four parts, each with its own vertices and UVs: the two wide faces
 * and the two narrow edges, split half way round the edge radii. Faces and edges get separate
 * material groups (0 = faces, 1 = edges and the two end faces), so a laminated strip can show its
 * veneer plies on the edges while its faces show long grain. Ends are finished the way a maker
 * finishes them: corners rounded in plan and every edge eased with a small round-over.
 *
 * Normals are analytic: each vertex combines its section normal with the slope of the section
 * along the path (round-overs, tapers), then the bend's stretch of the outer side.
 */
export type StripUvMode = "grain-along-path" | "brushed-along-path";

export interface StripSpec extends SectionSpec {
  path: StripPath;
  /** Centre of the section along N, metres (0 = on the path). */
  offset?: number;
  /** Wood grain runs along v; brushed metal streaks along u. Both should follow the path. */
  uv?: StripUvMode;
  /**
   * UV scale: `along` multiplies the path coordinate on every part, `across` the section
   * coordinate of the two faces (edges keep metres, so veneer plies keep their thickness).
   */
  uvScale?: { along?: number; across?: number };
}

export const STRIP_FACE_GROUP = 0;
export const STRIP_EDGE_GROUP = 1;

const LINE_STEP = 0.004;
const BEND_STEP = (2.5 * Math.PI) / 180;
const DEDUPE = 1e-7;
const MIN_TANGENT = 1e-3;

interface Ring {
  s: number;
  pose: PathPoint;
  samples: Float64Array;
}

function ringDistances(spec: StripSpec): number[] {
  const { from, to } = spec;
  const values = [from, to];
  const lineCount = Math.max(1, Math.ceil((to - from) / LINE_STEP));
  for (let index = 1; index < lineCount; index += 1) values.push(from + ((to - from) * index) / lineCount);
  for (const bend of bendRanges(spec.path)) {
    const low = Math.max(bend.from, from);
    const high = Math.min(bend.to, to);
    if (high <= low) continue;
    const steps = Math.max(1, Math.ceil((Math.abs(bend.sweep) * (high - low)) / (bend.to - bend.from) / BEND_STEP));
    for (let index = 0; index <= steps; index += 1) values.push(low + ((high - low) * index) / steps);
  }
  for (const value of [spec.cornerRadius, spec.endRadius]) {
    for (const isStart of [true, false]) {
      const radius = atEnd(value, isStart);
      if (radius <= 0) continue;
      for (let step = 1; step <= END_STEPS; step += 1) {
        const distance = radius * (1 - Math.cos((step / END_STEPS) * QUARTER));
        values.push(isStart ? from + distance : to - distance);
      }
    }
  }
  const sorted = values.filter((value) => value >= from && value <= to).sort((a, b) => a - b);
  return sorted.filter((value, index) => index === 0 || value - sorted[index - 1] > DEDUPE);
}

interface Buffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  /** Path direction (x, y) of each surface vertex, kept for brushed strips only. */
  directions: number[];
}

/** Maps a section point (x across the width, y across the thickness) and its normal onto the path. */
function pushVertex(buffers: Buffers, pose: PathPoint, offset: number, local: readonly [number, number], normal: readonly [number, number, number], uv: readonly [number, number]) {
  const [x, y] = local;
  const sin = Math.sin(pose.heading);
  const cos = Math.cos(pose.heading);
  const along = y + offset;
  buffers.positions.push(pose.x + sin * along, pose.y - cos * along, x);
  // Bending stretches the outer side along the path; normals follow the inverse of that stretch.
  const stretch = Math.max(1 - pose.curvature * along, 1e-3);
  const [lx, ly, lz] = normal;
  const wx = sin * ly + (cos * lz) / stretch;
  const wy = -cos * ly + (sin * lz) / stretch;
  const length = Math.hypot(wx, wy, lx) || 1;
  buffers.normals.push(wx / length, wy / length, lx / length);
  buffers.uvs.push(uv[0], uv[1]);
}

function buildRings(spec: StripSpec): Ring[] {
  return ringDistances(spec).map((s) => ({ s, pose: pointAt(spec.path, s), samples: sampleSection(sectionAt(spec, s)) }));
}

function writeSurface(spec: StripSpec, rings: readonly Ring[], buffers: Buffers) {
  const offset = spec.offset ?? 0;
  const brushed = spec.uv === "brushed-along-path";
  const along = spec.uvScale?.along ?? 1;
  const across = spec.uvScale?.across ?? 1;
  rings.forEach((ring, index) => {
    const before = rings[Math.max(index - 1, 0)];
    const after = rings[Math.min(index + 1, rings.length - 1)];
    const ds = after.s - before.s || 1;
    for (let sample = 0; sample < ring.samples.length; sample += SAMPLE_STRIDE) {
      const [x, y, nx, ny, coordinate] = ring.samples.subarray(sample, sample + SAMPLE_STRIDE);
      const dx = (after.samples[sample] - before.samples[sample]) / ds;
      const dy = (after.samples[sample + 1] - before.samples[sample + 1]) / ds;
      const lz = -(nx * dx + ny * dy);
      const length = Math.hypot(nx, ny, lz) || 1;
      const isFace = Math.floor(sample / SAMPLE_STRIDE / PART_SAMPLES) % 2 === 1;
      const section = isFace ? coordinate * across : coordinate;
      const uv: [number, number] = brushed ? [ring.s * along, section] : [section, ring.s * along];
      pushVertex(buffers, ring.pose, offset, [x, y], [nx / length, ny / length, lz / length], uv);
      if (brushed) buffers.directions.push(Math.cos(ring.pose.heading), Math.sin(ring.pose.heading));
    }
  });
}

function surfaceIndices(ringCount: number): { faces: number[]; edges: number[] } {
  const faces: number[] = [];
  const edges: number[] = [];
  const perRing = PART_CENTERS.length * PART_SAMPLES;
  for (let ring = 0; ring < ringCount - 1; ring += 1) {
    for (let part = 0; part < PART_CENTERS.length; part += 1) {
      const target = part % 2 === 0 ? edges : faces;
      for (let sample = 0; sample < PART_SAMPLES - 1; sample += 1) {
        const a = ring * perRing + part * PART_SAMPLES + sample;
        const b = a + 1;
        const c = a + perRing;
        const d = c + 1;
        target.push(a, b, c, b, d, c);
      }
    }
  }
  return { faces, edges };
}

/**
 * Flat end face (end grain) closing the strip at its first or last ring. Wood shows its plies
 * across the thickness; brushed metal is streaked across the width, continuing the brushing that
 * wraps round the rounded corners beside it.
 */
function writeCap(spec: StripSpec, ring: Ring, isEnd: boolean, buffers: Buffers, indices: number[]) {
  const offset = spec.offset ?? 0;
  const brushed = spec.uv === "brushed-along-path";
  const base = buffers.positions.length / 3;
  const direction = isEnd ? 1 : -1;
  pushVertex(buffers, ring.pose, offset, [0, 0], [0, 0, direction], [0, 0]);
  const outline: number[] = [];
  for (let part = 0; part < PART_CENTERS.length; part += 1) {
    for (let sample = 0; sample < PART_SAMPLES - 1; sample += 1) outline.push((part * PART_SAMPLES + sample) * SAMPLE_STRIDE);
  }
  for (const sample of outline) {
    const x = ring.samples[sample];
    const y = ring.samples[sample + 1];
    pushVertex(buffers, ring.pose, offset, [x, y], [0, 0, direction], brushed ? [x, y] : [y, x]);
  }
  for (let index = 0; index < outline.length; index += 1) {
    const current = base + 1 + index;
    const next = base + 1 + ((index + 1) % outline.length);
    if (isEnd) indices.push(base, current, next);
    else indices.push(base, next, current);
  }
}

/**
 * Brushing is a straight-line process, so its streaks stay parallel to the path even where the
 * ends round over. Tangents derived from the UVs turn with the converging end rings and would draw
 * a mitre-like streak across each corner; this points them along the path instead.
 */
function alignTangentsToPath(geometry: BufferGeometry, directions: readonly number[]) {
  const tangents = geometry.getAttribute("tangent");
  const normals = geometry.getAttribute("normal");
  for (let index = 0; index < directions.length / 2; index += 1) {
    const tx = directions[index * 2];
    const ty = directions[index * 2 + 1];
    const dot = tx * normals.getX(index) + ty * normals.getY(index);
    const x = tx - dot * normals.getX(index);
    const y = ty - dot * normals.getY(index);
    const z = -dot * normals.getZ(index);
    const length = Math.hypot(x, y, z);
    if (length < MIN_TANGENT) continue;
    tangents.setXYZ(index, x / length, y / length, z / length);
  }
}

export function buildStrip(spec: StripSpec): BufferGeometry {
  const rings = buildRings(spec);
  const buffers: Buffers = { positions: [], normals: [], uvs: [], directions: [] };
  writeSurface(spec, rings, buffers);
  const { faces, edges } = surfaceIndices(rings.length);
  writeCap(spec, rings[0], false, buffers, edges);
  writeCap(spec, rings[rings.length - 1], true, buffers, edges);

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(buffers.positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(buffers.normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(buffers.uvs, 2));
  geometry.setIndex([...faces, ...edges]);
  geometry.addGroup(0, faces.length, STRIP_FACE_GROUP);
  geometry.addGroup(faces.length, edges.length, STRIP_EDGE_GROUP);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  addTangents(geometry);
  if (buffers.directions.length > 0) alignTangentsToPath(geometry, buffers.directions);
  return geometry;
}
