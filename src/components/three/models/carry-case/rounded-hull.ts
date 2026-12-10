import { Float32BufferAttribute, type BufferGeometry } from "three";

import type { SampledOutline } from "../../geometry/rect-outline";
import { addTangents } from "../../geometry/tangents";
import { buildSectionLoft, type SectionRing } from "../../geometry/section-loft";

/**
 * Small cast parts of the zip (slider bodies, pull tabs) as rounded slabs over a "rounded hull":
 * the convex hull of a few discs. Two discs of different radii make a tapered paddle, four make a
 * rounded trapezoid. Superellipse slabs cannot taper, and a pull that is wider at its foot than at
 * its neck, on a slider wider at its shoulder than at its nose, is what reads as a zip.
 *
 * Insetting a hull shrinks every disc; scaling it scales discs and centres. Neither turns an edge,
 * so every ring of a slab has the same normals column by column and the loft shades smoothly.
 */
export interface HullDisc {
  x: number;
  y: number;
  r: number;
}

export interface HullSlabSpec {
  /** Discs in counter-clockwise order round the origin (the flat faces close towards it). */
  discs: readonly HullDisc[];
  /** Extent along +Z, metres (the front crown is added on top). */
  thickness: number;
  backRadius: number;
  frontRadius: number;
  frontDome?: number;
}

const ARC_STEP = Math.PI / 14;
const EDGE_STEPS = 3;
const BEVEL_STEPS = 6;
const CAP_RINGS = 5;
const QUARTER_TURN = Math.PI / 2;
const FULL_TURN = Math.PI * 2;

interface HullCorner {
  /** Outward normal of the edge leaving this disc. */
  nx: number;
  ny: number;
  start: number;
  sweep: number;
  steps: number;
}

/** Edge normals and the arc each disc contributes; independent of inset and scale. */
function hullCorners(discs: readonly HullDisc[]): HullCorner[] {
  const normals = discs.map((disc, index) => {
    const next = discs[(index + 1) % discs.length];
    const length = Math.hypot(next.x - disc.x, next.y - disc.y) || 1;
    const ux = (next.x - disc.x) / length;
    const uy = (next.y - disc.y) / length;
    // Tilted from the centre line's normal so the edge touches both discs: n · u = (r0 − r1) / length.
    const tilt = Math.min(Math.max((disc.r - next.r) / length, -1), 1);
    const straight = Math.sqrt(1 - tilt * tilt);
    return { nx: uy * straight + ux * tilt, ny: -ux * straight + uy * tilt };
  });
  return normals.map((normal, index) => {
    const incoming = normals[(index + normals.length - 1) % normals.length];
    const start = Math.atan2(incoming.ny, incoming.nx);
    const sweep = (((Math.atan2(normal.ny, normal.nx) - start) % FULL_TURN) + FULL_TURN) % FULL_TURN;
    return { ...normal, start, sweep, steps: Math.max(1, Math.ceil(sweep / ARC_STEP)) };
  });
}

function emptyOutline(count: number): SampledOutline {
  const make = () => new Float64Array(count);
  return { count, x: make(), y: make(), nx: make(), ny: make(), s: make() };
}

/** One ring: discs shrunk by `inset`, then the whole hull scaled by `scale` about the origin. */
function sampleHull(discs: readonly HullDisc[], corners: readonly HullCorner[], inset: number, scale: number): SampledOutline {
  const count = corners.reduce((sum, corner) => sum + corner.steps + EDGE_STEPS, 0) + 1;
  const outline = emptyOutline(count);
  let index = 0;
  const push = (x: number, y: number, nx: number, ny: number) => {
    if (index > 0) outline.s[index] = outline.s[index - 1] + Math.hypot(x - outline.x[index - 1], y - outline.y[index - 1]);
    outline.x[index] = x;
    outline.y[index] = y;
    outline.nx[index] = nx;
    outline.ny[index] = ny;
    index += 1;
  };
  discs.forEach((disc, discIndex) => {
    const corner = corners[discIndex];
    const next = discs[(discIndex + 1) % discs.length];
    const radius = Math.max(disc.r - inset, 0) * scale;
    const nextRadius = Math.max(next.r - inset, 0) * scale;
    for (let step = 0; step <= corner.steps; step += 1) {
      const angle = corner.start + (corner.sweep * step) / corner.steps;
      push(disc.x * scale + Math.cos(angle) * radius, disc.y * scale + Math.sin(angle) * radius, Math.cos(angle), Math.sin(angle));
    }
    const fromX = disc.x * scale + corner.nx * radius;
    const fromY = disc.y * scale + corner.ny * radius;
    const toX = next.x * scale + corner.nx * nextRadius;
    const toY = next.y * scale + corner.ny * nextRadius;
    for (let step = 1; step < EDGE_STEPS; step += 1) {
      const mix = step / EDGE_STEPS;
      push(fromX + (toX - fromX) * mix, fromY + (toY - fromY) * mix, corner.nx, corner.ny);
    }
  });
  push(outline.x[0], outline.y[0], outline.nx[0], outline.ny[0]);
  return outline;
}

function slabRings(spec: HullSlabSpec): SectionRing[] {
  const corners = hullCorners(spec.discs);
  const limit = Math.min(...spec.discs.map((disc) => disc.r), spec.thickness / 2) * 0.98;
  const back = Math.min(spec.backRadius, limit);
  const front = Math.min(spec.frontRadius, limit);
  const dome = spec.frontDome ?? 0;
  const ring = (inset: number, scale: number, w: number): SectionRing => ({ section: sampleHull(spec.discs, corners, inset, scale), w });
  const rings: SectionRing[] = [];
  for (let step = 0; step < CAP_RINGS; step += 1) rings.push(ring(back, step / CAP_RINGS, 0));
  for (let step = 0; step <= BEVEL_STEPS; step += 1) {
    const angle = (step / BEVEL_STEPS) * QUARTER_TURN;
    rings.push(ring(back * (1 - Math.sin(angle)), 1, back * (1 - Math.cos(angle))));
  }
  for (let step = 0; step <= BEVEL_STEPS; step += 1) {
    const angle = (step / BEVEL_STEPS) * QUARTER_TURN;
    rings.push(ring(front * (1 - Math.cos(angle)), 1, spec.thickness - front + front * Math.sin(angle)));
  }
  for (let step = CAP_RINGS - 1; step >= 0; step -= 1) {
    const scale = step / CAP_RINGS;
    rings.push(ring(front, scale, spec.thickness + dome * (1 - scale * scale)));
  }
  return rings;
}

/**
 * Planar UVs (x, y): brushed metal then runs straight across the part instead of spinning round
 * its outline, which drew an X of crossed highlights on every flat face.
 */
function planarUvs(geometry: BufferGeometry): BufferGeometry {
  const positions = geometry.getAttribute("position");
  const uvs = new Float32Array(positions.count * 2);
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    uvs[vertex * 2] = positions.getX(vertex);
    uvs[vertex * 2 + 1] = positions.getY(vertex);
  }
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  return addTangents(geometry);
}

/** Rounded slab over the hull, back face at z = 0, front face (with its crown) towards +Z. */
export function buildHullSlab(spec: HullSlabSpec): BufferGeometry {
  return planarUvs(buildSectionLoft(slabRings(spec)));
}
