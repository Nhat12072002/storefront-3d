import { BufferGeometry, Float32BufferAttribute, Vector3, type Curve } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { superellipsePoint } from "./superellipse";
import { addTangents } from "./tangents";

/**
 * Sweep: a closed cross-section carried along a path. Headbands, yoke forks, sliders, cables and
 * ear hooks are sweeps. UVs are in metres (u along the path, v around the section).
 */

/** Closed loop, counter-clockwise in the (normal, binormal) plane; the first point is not repeated. */
export type Section = ReadonlyArray<readonly [number, number]>;

export interface SweepOptions {
  path: Curve<Vector3>;
  section: Section;
  /** Rings along the path. */
  segments: number;
  closedPath?: boolean;
  /** Fixed second section axis for planar paths (keeps a flat band from twisting). */
  binormal?: Vector3;
  /** Flat caps on both ends of an open path. */
  caps?: boolean;
  /** Section scale (normal axis, binormal axis) at path parameter t ∈ [0, 1]. */
  scaleAt?: (t: number) => readonly [number, number];
}

interface Frame {
  point: Vector3;
  tangent: Vector3;
  normal: Vector3;
  binormal: Vector3;
}

function buildFrames(options: SweepOptions): Frame[] {
  const { path, segments, closedPath = false, binormal } = options;
  const frenet = binormal ? null : path.computeFrenetFrames(segments, closedPath);
  const frames: Frame[] = [];
  for (let index = 0; index <= segments; index += 1) {
    const t = index / segments;
    const point = path.getPointAt(closedPath && index === segments ? 0 : t);
    if (binormal && !frenet) {
      const tangent = path.getTangentAt(closedPath && index === segments ? 0 : t);
      const normal = new Vector3().crossVectors(binormal, tangent).normalize();
      frames.push({ point, tangent, normal, binormal: binormal.clone() });
      continue;
    }
    if (!frenet) continue;
    const frameIndex = closedPath && index === segments ? 0 : index;
    frames.push({
      point,
      tangent: frenet.tangents[frameIndex],
      normal: frenet.normals[frameIndex],
      binormal: frenet.binormals[frameIndex],
    });
  }
  return frames;
}

function sectionLengths(section: Section): number[] {
  const lengths = [0];
  for (let index = 1; index <= section.length; index += 1) {
    const [x0, y0] = section[index - 1];
    const [x1, y1] = section[index % section.length];
    lengths.push(lengths[index - 1] + Math.hypot(x1 - x0, y1 - y0));
  }
  return lengths;
}

function buildTube(options: SweepOptions, frames: readonly Frame[]): BufferGeometry {
  const { section, segments, scaleAt } = options;
  const columns = section.length + 1;
  const positions = new Float32Array(frames.length * columns * 3);
  const uvs = new Float32Array(frames.length * columns * 2);
  const vLengths = sectionLengths(section);
  const pathLength = options.path.getLength();
  const offset = new Vector3();

  frames.forEach((frame, ring) => {
    const [scaleN, scaleB] = scaleAt ? scaleAt(ring / segments) : [1, 1];
    for (let column = 0; column < columns; column += 1) {
      const [sx, sy] = section[column % section.length];
      offset.copy(frame.normal).multiplyScalar(sx * scaleN).addScaledVector(frame.binormal, sy * scaleB);
      const vertex = ring * columns + column;
      positions.set([frame.point.x + offset.x, frame.point.y + offset.y, frame.point.z + offset.z], vertex * 3);
      uvs.set([(ring / segments) * pathLength, vLengths[column]], vertex * 2);
    }
  });

  const indices: number[] = [];
  for (let ring = 0; ring < frames.length - 1; ring += 1) {
    for (let column = 0; column < section.length; column += 1) {
      const a = ring * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  repairTubeNormals(geometry, frames.length, columns, options.closedPath ?? false);
  return geometry;
}

function averageInto(normals: Float32Array, first: number, second: number) {
  const x = normals[first * 3] + normals[second * 3];
  const y = normals[first * 3 + 1] + normals[second * 3 + 1];
  const z = normals[first * 3 + 2] + normals[second * 3 + 2];
  const length = Math.hypot(x, y, z) || 1;
  normals.set([x / length, y / length, z / length], first * 3);
  normals.set([x / length, y / length, z / length], second * 3);
}

function repairTubeNormals(geometry: BufferGeometry, rings: number, columns: number, closedPath: boolean) {
  const normals = geometry.getAttribute("normal").array as Float32Array;
  for (let ring = 0; ring < rings; ring += 1) averageInto(normals, ring * columns, ring * columns + columns - 1);
  if (!closedPath) return;
  for (let column = 0; column < columns; column += 1) averageInto(normals, column, (rings - 1) * columns + column);
}

function buildCap(options: SweepOptions, frame: Frame, scale: readonly [number, number], isEnd: boolean) {
  const { section } = options;
  const direction = isEnd ? frame.tangent.clone() : frame.tangent.clone().negate();
  const positions: number[] = [frame.point.x, frame.point.y, frame.point.z];
  const normals: number[] = [direction.x, direction.y, direction.z];
  const uvs: number[] = [0, 0];
  const offset = new Vector3();
  for (const [sx, sy] of section) {
    offset.copy(frame.normal).multiplyScalar(sx * scale[0]).addScaledVector(frame.binormal, sy * scale[1]);
    positions.push(frame.point.x + offset.x, frame.point.y + offset.y, frame.point.z + offset.z);
    normals.push(direction.x, direction.y, direction.z);
    uvs.push(sx, sy);
  }
  const indices: number[] = [];
  for (let index = 1; index <= section.length; index += 1) {
    const next = index === section.length ? 1 : index + 1;
    if (isEnd) indices.push(0, index, next);
    else indices.push(0, next, index);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

export function buildSweep(options: SweepOptions): BufferGeometry {
  const frames = buildFrames(options);
  const tube = buildTube(options, frames);
  if (!options.caps || options.closedPath) {
    tube.computeBoundingSphere();
    return addTangents(tube);
  }
  const first = frames[0];
  const last = frames[frames.length - 1];
  const startScale = options.scaleAt ? options.scaleAt(0) : ([1, 1] as const);
  const endScale = options.scaleAt ? options.scaleAt(1) : ([1, 1] as const);
  const merged = mergeGeometries([tube, buildCap(options, first, startScale, false), buildCap(options, last, endScale, true)]);
  tube.dispose();
  merged.computeBoundingSphere();
  return addTangents(merged);
}

// ───────────────────────────── Sections ─────────────────────────────

/** Superellipse cross-section, `width` along the normal axis and `height` along the binormal axis. */
export function superellipseSection(width: number, height: number, exponent: number, count = 24): Section {
  const points: Array<readonly [number, number]> = [];
  const shape = { a: width / 2, b: height / 2, n: exponent };
  for (let index = 0; index < count; index += 1) {
    points.push(superellipsePoint(shape, (index / count) * Math.PI * 2));
  }
  return points;
}

export function circleSection(radius: number, count = 16): Section {
  return superellipseSection(radius * 2, radius * 2, 2, count);
}
