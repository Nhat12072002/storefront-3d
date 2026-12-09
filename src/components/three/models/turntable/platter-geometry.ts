import { BoxGeometry, Matrix4, type BufferGeometry } from "three";

import { buildLathe, type LathePoint } from "../../geometry/lathe";
import { mergeParts } from "../../geometry/parts";
import { RECORD_SPEC } from "./specs";
import type { TurntableLayout } from "./layout";

/**
 * Platter, mat, record and spindle as lathes around the spindle axis, in the platter's frame
 * (origin on the axis at the platter's underside, +Y up). Sharp machined corners are written as
 * doubled profile points: the lathe smooths normals across every point, and a doubled point keeps
 * the crease crisp, the way a turned edge catches one thin line of light.
 */
const PLATTER_SEGMENTS = 192;
const SMALL_SEGMENTS = 48;
const CHAMFER = 0.0012;
/** Belt groove round the belt platter's rim (the belt rides in it). */
const BELT_GROOVE = { halfHeight: 0.002, depth: 0.0012 } as const;
const GROOVE_STEPS = 8;
/** Direct-drive rim: recessed strobe band with four rows of raised dots (45/33 rpm at 50/60 Hz). */
const STROBE = { bottom: 0.0032, top: 0.0158, recess: 0.0006, dotHeight: 0.0014, dotDepth: 0.0008 } as const;
const STROBE_ROWS = [133, 160, 180, 216] as const;
const FELT_MAT_INSET = 0.004;
const RUBBER_MAT_INSET = 0.004;
const RUBBER_RIDGE = { height: 0.0008, pitch: 0.0062, width: 0.0026, innerRadius: 0.062 } as const;
const SPINDLE = { radius: 0.00362, boss: 0.0042, length: 0.0166 } as const;
const BEARING_RADIUS = 0.021;
/** Outer edge of the record's playing band and inner edge (start of the run-out). */
const BAND_OUTER = 0.146;
const BAND_INNER = 0.058;
const PLAYING_SURFACE = 0.0015;
const LABEL_SURFACE = 0.00175;
/** The run-out climbs onto the label's edge over this width. */
const LABEL_LIP = 0.0004;

/** Profile point repeated, so the lathe keeps a crisp crease there. */
function crease(radius: number, height: number): LathePoint[] {
  return [
    [radius, height],
    [radius, height],
  ];
}

function beltPlatterProfile(radius: number, thickness: number): LathePoint[] {
  const middle = thickness / 2;
  const { halfHeight, depth } = BELT_GROOVE;
  // Inner points of a half-round channel; its two lips are the creases on either side.
  const groove: LathePoint[] = [];
  for (let step = 1; step < GROOVE_STEPS; step += 1) {
    const angle = -Math.PI / 2 + (step / GROOVE_STEPS) * Math.PI;
    groove.push([radius - depth * Math.cos(angle), middle + halfHeight * Math.sin(angle)]);
  }
  return [
    [0, 0],
    ...crease(radius - CHAMFER, 0),
    ...crease(radius, CHAMFER),
    ...crease(radius, middle - halfHeight),
    ...groove,
    ...crease(radius, middle + halfHeight),
    ...crease(radius, thickness - CHAMFER),
    ...crease(radius - CHAMFER, thickness),
    [0, thickness],
  ];
}

function directPlatterProfile(radius: number, thickness: number): LathePoint[] {
  const band = radius - STROBE.recess;
  return [
    [0, 0],
    ...crease(radius - CHAMFER, 0),
    ...crease(radius, CHAMFER),
    ...crease(radius, STROBE.bottom),
    ...crease(band, STROBE.bottom),
    ...crease(band, STROBE.top),
    ...crease(radius, STROBE.top),
    ...crease(radius, thickness - CHAMFER),
    ...crease(radius - CHAMFER, thickness),
    [0, thickness],
  ];
}

/** Raised strobe dots on the recessed band: one merged mesh, rows with their own dot counts. */
function buildStrobeDots(radius: number): BufferGeometry {
  const band = radius - STROBE.recess;
  const rowPitch = (STROBE.top - STROBE.bottom) / STROBE_ROWS.length;
  const matrix = new Matrix4();
  const parts: BufferGeometry[] = [];
  STROBE_ROWS.forEach((count, row) => {
    const width = ((Math.PI * 2 * band) / count) * 0.5;
    const dot = new BoxGeometry(width, STROBE.dotHeight, STROBE.dotDepth);
    const y = STROBE.bottom + rowPitch * (row + 0.5);
    for (let index = 0; index < count; index += 1) {
      const angle = ((index + (row % 2) * 0.5) / count) * Math.PI * 2;
      matrix.makeRotationY(angle).setPosition(Math.sin(angle) * band, y, Math.cos(angle) * band);
      parts.push(dot.clone().applyMatrix4(matrix));
    }
    dot.dispose();
  });
  return mergeParts(parts);
}

function matProfile(layout: TurntableLayout, base: number): LathePoint[] {
  const { drive } = layout;
  if (layout.params.drive === "belt") {
    // Pressed felt: a soft-edged disc.
    const radius = drive.platterRadius - FELT_MAT_INSET;
    const top = base + drive.matThickness;
    return [[0, base], [radius - 0.0012, base], [radius, base + 0.0012], [radius, top - 0.0012], [radius - 0.0012, top], [0, top]];
  }
  // Moulded rubber: a thin disc with concentric ridges the record rests on.
  const radius = drive.platterRadius - RUBBER_MAT_INSET;
  const deck = base + drive.matThickness - RUBBER_RIDGE.height;
  const profile: LathePoint[] = [[0, base], [radius - 0.001, base], [radius, base + 0.001], [radius, deck - 0.0006], [radius - 0.0008, deck]];
  for (let ridge = radius - 0.004; ridge - RUBBER_RIDGE.width > RUBBER_RIDGE.innerRadius; ridge -= RUBBER_RIDGE.pitch) {
    const edge = RUBBER_RIDGE.width * 0.2;
    profile.push([ridge, deck], [ridge - edge, deck + RUBBER_RIDGE.height], [ridge - RUBBER_RIDGE.width + edge, deck + RUBBER_RIDGE.height], [ridge - RUBBER_RIDGE.width, deck]);
  }
  profile.push([0, deck]);
  return profile;
}

export interface RecordGeometries {
  /** Bottom, edge, bead and run-out (plain vinyl). */
  vinyl: BufferGeometry;
  /** Playing band (grooved vinyl); v runs from its outer edge inwards. */
  grooves: BufferGeometry;
  label: BufferGeometry;
}

/**
 * Polar UVs for the label's print: u once round the record (0 at the front), v the radius as a
 * share of the label's radius. The lathe's u is a length round its widest ring; v is replaced.
 */
function labelUvs(geometry: BufferGeometry): BufferGeometry {
  const uv = geometry.getAttribute("uv");
  const position = geometry.getAttribute("position");
  const circumference = Math.PI * 2 * (RECORD_SPEC.labelRadius + LABEL_LIP);
  for (let index = 0; index < uv.count; index += 1) {
    const radius = Math.hypot(position.getX(index), position.getZ(index));
    uv.setXY(index, uv.getX(index) / circumference, radius / RECORD_SPEC.labelRadius);
  }
  uv.needsUpdate = true;
  return geometry;
}

function buildRecord(base: number): RecordGeometries {
  const { radius, thickness, labelRadius, holeRadius } = RECORD_SPEC;
  const y = (height: number) => base + height;
  const outer = buildLathe(
    [
      [holeRadius, y(0)],
      [radius - 0.0006, y(0)],
      [radius, y(0.0006)],
      [radius, y(thickness - 0.0006)],
      [radius - 0.0006, y(thickness)],
      [radius - 0.0024, y(thickness)],
      [BAND_OUTER + 0.0003, y(PLAYING_SURFACE)],
      [BAND_OUTER, y(PLAYING_SURFACE)],
    ],
    PLATTER_SEGMENTS,
  );
  const runOut = buildLathe([[BAND_INNER, y(PLAYING_SURFACE)], [labelRadius + LABEL_LIP, y(PLAYING_SURFACE)]], PLATTER_SEGMENTS);
  const vinyl = mergeParts([outer, runOut]);
  return {
    vinyl,
    grooves: buildLathe([[BAND_OUTER, y(PLAYING_SURFACE)], [BAND_INNER, y(PLAYING_SURFACE)]], PLATTER_SEGMENTS),
    label: labelUvs(
      buildLathe(
        [
          [labelRadius + LABEL_LIP, y(PLAYING_SURFACE)],
          ...crease(labelRadius, y(LABEL_SURFACE)),
          ...crease(holeRadius, y(LABEL_SURFACE)),
          [holeRadius, y(0)],
        ],
        PLATTER_SEGMENTS,
      ),
    ),
  };
}

export interface PlatterGeometries {
  platter: BufferGeometry;
  /** Strobe dots (direct drive) or null. */
  dots: BufferGeometry | null;
  /** Bearing collar showing in the gap under a belt-drive platter, or null. */
  bearing: BufferGeometry | null;
  mat: BufferGeometry;
  spindle: BufferGeometry;
  record: RecordGeometries | null;
}

export function buildPlatterGeometries(layout: TurntableLayout): PlatterGeometries {
  const { drive, params } = layout;
  const radius = drive.platterRadius;
  const thickness = drive.platterThickness;
  const isBelt = params.drive === "belt";
  const matTop = thickness + drive.matThickness;
  const spindleTop = thickness + SPINDLE.length;
  return {
    platter: buildLathe(isBelt ? beltPlatterProfile(radius, thickness) : directPlatterProfile(radius, thickness), PLATTER_SEGMENTS),
    dots: isBelt ? null : buildStrobeDots(radius),
    bearing: isBelt
      ? buildLathe([[0, -drive.platterGap], [BEARING_RADIUS, -drive.platterGap], [BEARING_RADIUS, 0.0005], [0, 0.0005]], SMALL_SEGMENTS)
      : null,
    mat: buildLathe(matProfile(layout, thickness), PLATTER_SEGMENTS),
    spindle: buildLathe(
      [
        [0, thickness - 0.001],
        [SPINDLE.boss, thickness - 0.001],
        [SPINDLE.boss, matTop + 0.0004],
        [SPINDLE.radius, matTop + 0.0009],
        [SPINDLE.radius, spindleTop - 0.0012],
        [SPINDLE.radius * 0.86, spindleTop - 0.0004],
        [SPINDLE.radius * 0.5, spindleTop],
        [0, spindleTop],
      ],
      SMALL_SEGMENTS,
    ),
    record: params.record ? buildRecord(matTop) : null,
  };
}
