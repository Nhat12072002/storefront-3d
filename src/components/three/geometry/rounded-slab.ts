import type { BufferGeometry } from "three";

import { buildLoft, type LoftRow, type LoftUvMode } from "./loft";
import { insetShape, scaleShape, type SuperellipseShape } from "./superellipse";

/**
 * Rounded slab: a superellipse outline extruded along +Z with rounded (quarter-circle) edges and
 * optionally domed faces. This is the "moulded part" primitive: ear-cup housings, outer caps,
 * baffles, dials, buttons and badge discs are all slabs with different proportions.
 */
export interface SlabSpec {
  /** Outline of the side wall. */
  shape: SuperellipseShape;
  /** Extent along +Z, in metres (domes are added on top). */
  thickness: number;
  /** Edge radius where the back face (w = 0) meets the side wall. */
  backRadius: number;
  /** Edge radius where the front face (w = thickness) meets the side wall. */
  frontRadius: number;
  /** How far the back face bulges outwards (towards −Z). */
  backDome?: number;
  /** How far the front face bulges outwards (towards +Z). */
  frontDome?: number;
  bevelSegments?: number;
  capRings?: number;
}

const DEFAULT_BEVEL_SEGMENTS = 8;
const DEFAULT_CAP_RINGS = 6;
const QUARTER_TURN = Math.PI / 2;

function safeRadius(spec: SlabSpec, radius: number): number {
  const limit = Math.min(spec.shape.a, spec.shape.b, spec.thickness / 2);
  return Math.max(0, Math.min(radius, limit * 0.98));
}

function backRows(spec: SlabSpec, radius: number, bevelSegments: number, capRings: number): LoftRow[] {
  const rows: LoftRow[] = [];
  const capShape = insetShape(spec.shape, radius);
  const dome = spec.backDome ?? 0;
  for (let ring = 0; ring < capRings; ring += 1) {
    const scale = ring / capRings;
    rows.push({ shape: scaleShape(capShape, scale), w: -dome * (1 - scale * scale) });
  }
  for (let step = 0; step <= bevelSegments; step += 1) {
    const angle = (step / bevelSegments) * QUARTER_TURN;
    rows.push({ shape: insetShape(spec.shape, radius * (1 - Math.sin(angle))), w: radius * (1 - Math.cos(angle)) });
  }
  return rows;
}

function frontRows(spec: SlabSpec, radius: number, bevelSegments: number, capRings: number): LoftRow[] {
  const rows: LoftRow[] = [];
  const base = spec.thickness - radius;
  for (let step = 0; step <= bevelSegments; step += 1) {
    const angle = (step / bevelSegments) * QUARTER_TURN;
    rows.push({ shape: insetShape(spec.shape, radius * (1 - Math.cos(angle))), w: base + radius * Math.sin(angle) });
  }
  const capShape = insetShape(spec.shape, radius);
  const dome = spec.frontDome ?? 0;
  for (let ring = capRings - 1; ring >= 0; ring -= 1) {
    const scale = ring / capRings;
    rows.push({ shape: scaleShape(capShape, scale), w: spec.thickness + dome * (1 - scale * scale) });
  }
  return rows;
}

/** Profile rows of a slab, back cap to front cap. */
export function slabRows(spec: SlabSpec): LoftRow[] {
  const bevelSegments = spec.bevelSegments ?? DEFAULT_BEVEL_SEGMENTS;
  const capRings = spec.capRings ?? DEFAULT_CAP_RINGS;
  const back = backRows(spec, safeRadius(spec, spec.backRadius), bevelSegments, capRings);
  const front = frontRows(spec, safeRadius(spec, spec.frontRadius), bevelSegments, capRings);
  return [...back, ...front];
}

export function buildSlab(spec: SlabSpec, segments: number, uv: LoftUvMode = "loft"): BufferGeometry {
  return buildLoft(slabRows(spec), { segments, uv });
}

/**
 * Open ring with a rounded tube-like cross-section that follows an outline: ear cushions, trim
 * rings and seals. The cross-section is a superellipse in the (radial, w) plane.
 */
export interface RingSpec {
  /** Outline of the outer edge of the ring. */
  shape: SuperellipseShape;
  /** Radial width (outer edge to inner opening), metres. */
  width: number;
  /** Thickness along +Z, metres. */
  height: number;
  /** Cross-section exponent: 2 = round tube, larger = boxier pillow. */
  sectionExponent: number;
  /** Points around the cross-section. */
  sectionSegments?: number;
}

const DEFAULT_SECTION_SEGMENTS = 28;

export function ringRows(spec: RingSpec): LoftRow[] {
  const segments = spec.sectionSegments ?? DEFAULT_SECTION_SEGMENTS;
  const halfWidth = spec.width / 2;
  const halfHeight = spec.height / 2;
  const exponent = 2 / spec.sectionExponent;
  const rows: LoftRow[] = [];
  // Counter-clockwise in the (outward, w) plane so the faces point out of the tube.
  for (let step = 0; step < segments; step += 1) {
    const angle = (step / segments) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const outward = halfWidth * Math.sign(cos) * Math.abs(cos) ** exponent;
    const height = halfHeight * Math.sign(sin) * Math.abs(sin) ** exponent;
    rows.push({ shape: insetShape(spec.shape, halfWidth - outward), w: halfHeight + height });
  }
  return rows;
}

export function buildRing(spec: RingSpec, segments: number): BufferGeometry {
  return buildLoft(ringRows(spec), { segments, closedProfile: true });
}
