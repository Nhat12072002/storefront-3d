import { CatmullRomCurve3, CurvePath, LineCurve3, Matrix4, Vector3, type BufferGeometry } from "three";

import { buildSweep, circleSection, superellipseSection } from "../../geometry/sweep";
import { filletProfile } from "./fillet-profile";

/**
 * Woven carry strap of the Can: it leaves a slot in the top cap, runs over the rounded top edge
 * and hangs down the side wall, loops round the top bar of a steel clip and is sewn back on itself.
 *
 * The strap lies in the vertical plane at `azimuth` (radians from +Z toward +X). Its centre line is
 * authored in that plane as (radial distance, height) and turned into place; the strap's width
 * runs along the horizontal tangent of the can, so it hugs the cylinder.
 */
export interface StrapSpec {
  azimuth: number;
  /** Can radius and height, the top edge fillet and the radius of the slot the strap enters. */
  radius: number;
  height: number;
  capFillet: number;
  slotRadius: number;
  /** Height of the clip's top bar (the bottom of the loop). */
  loopY: number;
}

export const STRAP = { width: 0.012, thickness: 0.0018, wire: 0.0012, clipWidth: 0.0158, clipHeight: 0.026, foldBack: 0.019 } as const;

/** Lift off the surfaces the strap rests on, so the two never share a plane. */
const CLEARANCE = 0.0001;
const BEND = 0.0014;
const POINT_SPACING = 0.0007;
const ARC_POINTS = 10;

type PlanePoint = readonly [radial: number, y: number];

function arcPoints(cx: number, cy: number, radius: number, from: number, to: number): PlanePoint[] {
  return Array.from({ length: ARC_POINTS + 1 }, (_, step) => {
    const angle = from + ((to - from) * step) / ARC_POINTS;
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius] as const;
  });
}

/** Clip top bar centre, in the strap plane. */
export function clipBar(spec: StrapSpec): PlanePoint {
  return [spec.radius + STRAP.thickness + STRAP.wire + 2 * CLEARANCE, spec.loopY];
}

function strapCentreLine(spec: StrapSpec): PlanePoint[] {
  const half = STRAP.thickness / 2 + CLEARANCE;
  const { radius, height, capFillet, slotRadius, loopY } = spec;
  // The loop turns round the clip bar with the bar's wire inside it.
  const turn = STRAP.wire + half + CLEARANCE;
  const [barX] = clipBar(spec);
  return [
    [slotRadius, height - 0.004],
    ...arcPoints(slotRadius + BEND, height + half - BEND, BEND, Math.PI, Math.PI / 2),
    ...arcPoints(radius - capFillet, height - capFillet, capFillet + half, Math.PI / 2, 0),
    ...arcPoints(barX, loopY, turn, Math.PI, Math.PI * 2),
    [barX + turn, loopY + STRAP.foldBack],
  ];
}

/** Point of the strap plane in the can's frame. */
function toWorld(spec: StrapSpec, [radial, y]: PlanePoint, out = new Vector3()): Vector3 {
  return out.set(Math.sin(spec.azimuth) * radial, y, Math.cos(spec.azimuth) * radial);
}

/** Resamples a polyline evenly so the Catmull-Rom curve through it keeps straight runs straight. */
function densify(points: readonly PlanePoint[]): PlanePoint[] {
  const result: PlanePoint[] = [points[0]];
  for (let index = 1; index < points.length; index += 1) {
    const [x0, y0] = points[index - 1];
    const [x1, y1] = points[index];
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / POINT_SPACING));
    for (let step = 1; step <= steps; step += 1) result.push([x0 + ((x1 - x0) * step) / steps, y0 + ((y1 - y0) * step) / steps]);
  }
  return result;
}

export function buildStrap(spec: StrapSpec): BufferGeometry {
  const points = densify(strapCentreLine(spec)).map((point) => toWorld(spec, point));
  const path = new CatmullRomCurve3(points, false, "centripetal");
  const tangent = new Vector3(Math.cos(spec.azimuth), 0, -Math.sin(spec.azimuth));
  return buildSweep({
    path,
    section: superellipseSection(STRAP.thickness, STRAP.width, 3.2, 28),
    segments: points.length * 2,
    binormal: tangent,
    caps: true,
  });
}

/**
 * Box-X stitching that holds the folded-back end, on the outer face of the strap: the box and its
 * two diagonals, the way load-bearing webbing loops are sewn.
 */
export function stitchBox(spec: StrapSpec): CurvePath<Vector3>[] {
  const [barX, barY] = clipBar(spec);
  const radial = barX + STRAP.wire + STRAP.thickness + 2 * CLEARANCE;
  const tangent = new Vector3(Math.cos(spec.azimuth), 0, -Math.sin(spec.azimuth));
  const across = STRAP.width / 2 - 0.0017;
  const [low, high] = [barY + 0.0062, barY + STRAP.foldBack - 0.0032];
  const at = (u: number, y: number) => toWorld(spec, [radial, y]).addScaledVector(tangent, u);
  const runs = [
    [at(-across, low), at(across, low), at(across, high), at(-across, high), at(-across, low)],
    [at(-across, low), at(across, high)],
    [at(across, low), at(-across, high)],
  ];
  return runs.map((corners) => {
    const curve = new CurvePath<Vector3>();
    for (let index = 1; index < corners.length; index += 1) curve.add(new LineCurve3(corners[index - 1], corners[index]));
    return curve;
  });
}

/**
 * Snap clip: a D-shaped steel loop whose top bar runs through the strap loop. It hangs from the bar
 * and leans in until its bottom touches the can.
 */
export function buildClip(spec: StrapSpec): BufferGeometry {
  const halfWidth = STRAP.clipWidth / 2;
  const depth = STRAP.clipHeight;
  // D outline: tight corners at the bar, a wide round belly at the bottom, one side straighter.
  const outline = filletProfile([
    [0, 0],
    [halfWidth, 0, 0.0028],
    [halfWidth, -depth, 0.0068],
    [-halfWidth, -depth, 0.0052],
    [-halfWidth, 0, 0.0028],
    [0, 0],
  ]);
  const loop = new CatmullRomCurve3(
    outline.slice(0, -1).map(([u, v]) => new Vector3(u, v, 0)),
    true,
    "centripetal",
  );
  const wire = buildSweep({ path: loop, section: circleSection(STRAP.wire, 14), segments: 160, closedPath: true });
  const [barX, barY] = clipBar(spec);
  const lean = Math.asin((barX - (spec.radius + STRAP.wire + CLEARANCE)) / depth);
  const radialAxis = new Vector3(Math.sin(spec.azimuth), 0, Math.cos(spec.azimuth));
  const tangent = new Vector3(Math.cos(spec.azimuth), 0, -Math.sin(spec.azimuth));
  // Clip frame: x along the can's tangent, y up the clip (leaning in at the bottom), z outward.
  const up = new Vector3(0, Math.cos(lean), 0).addScaledVector(radialAxis, Math.sin(lean));
  const outward = new Vector3().crossVectors(tangent, up);
  return wire.applyMatrix4(new Matrix4().makeBasis(tangent, up, outward).setPosition(toWorld(spec, [barX, barY])));
}
