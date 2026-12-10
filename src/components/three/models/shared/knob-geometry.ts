import type { BufferGeometry } from "three";

import { buildLathe, type LathePoint } from "../../geometry/lathe";
import { addTangents } from "../../geometry/tangents";

/**
 * Turned control knobs (volume dials, input selectors, thumb wheels) as lathes around +Y: the base
 * sits at y = 0 and the top face at y = `height`. Turn the geometry to face the panel it stands on.
 *
 * Knurling is cut into the side wall as shallow vertical ridges. On machined aluminium they catch
 * the key light as a row of fine highlights, which is what makes a knob read as metal at product
 * shot distance; a smooth cylinder reads as plastic.
 */
export interface KnobSpec {
  radius: number;
  height: number;
  /** Chamfer on the top edge; the bottom edge gets a third of it. */
  chamfer: number;
  /** Knurl ridges round the side wall; 0 or omitted = smooth wall. */
  ridges?: number;
  /** Radial depth of the knurl grooves, metres. */
  ridgeDepth?: number;
  /** Knurled share of the wall height, measured from the bottom (the rest is a smooth collar). */
  knurlShare?: number;
  /** Depth of a shallow dish turned into the top face, metres (0 = flat). */
  dish?: number;
  /** Thin flange round the foot of the knob (skirt radius > radius). */
  skirt?: { radius: number; height: number };
}

const DEFAULT_RIDGE_DEPTH = 0.00025;
/** Lathe segments per knurl ridge: enough for a rounded groove profile. */
const SEGMENTS_PER_RIDGE = 6;
const SMOOTH_SEGMENTS = 96;
const DISH_STEPS = 8;
const EPSILON = 1e-7;
/** Radial step between a knurl band and its smooth collar. */
const COLLAR_STEP = 1e-6;

function knobProfile(spec: KnobSpec): { profile: LathePoint[]; knurlTop: number } {
  const { radius, height, chamfer } = spec;
  const footChamfer = chamfer / 3;
  const profile: LathePoint[] = [[0, 0]];
  let wallBottom = footChamfer;
  if (spec.skirt) {
    const skirt = spec.skirt;
    profile.push([skirt.radius - footChamfer, 0], [skirt.radius, footChamfer], [skirt.radius, skirt.height], [radius, skirt.height]);
    wallBottom = skirt.height;
  } else {
    profile.push([radius - footChamfer, 0], [radius, footChamfer]);
  }
  const wallTop = height - chamfer;
  const knurlTop = spec.knurlShare === undefined ? wallTop : wallBottom + (wallTop - wallBottom) * spec.knurlShare;
  profile.push([radius, wallBottom]);
  if (knurlTop < wallTop - COLLAR_STEP) {
    // A knurl band that stops short of the top leaves a smooth collar: the collar's rings sit a
    // hair inside the wall radius, so the knurl cut (which only moves rings at the full radius)
    // ends in a small machined step instead of fading out.
    profile.push([radius, knurlTop], [radius - COLLAR_STEP, knurlTop + COLLAR_STEP], [radius - COLLAR_STEP, wallTop]);
  } else {
    profile.push([radius, wallTop]);
  }
  profile.push([radius - chamfer, height]);
  const dish = spec.dish ?? 0;
  const faceRadius = radius - chamfer;
  for (let step = 1; step <= DISH_STEPS; step += 1) {
    const share = 1 - step / DISH_STEPS;
    profile.push([faceRadius * share, height - dish * (1 - share * share)]);
  }
  return { profile, knurlTop };
}

/** Cuts the knurl into the vertices of the side wall below `knurlTop`. */
function cutKnurl(geometry: BufferGeometry, spec: KnobSpec, knurlTop: number) {
  const ridges = spec.ridges ?? 0;
  const depth = spec.ridgeDepth ?? DEFAULT_RIDGE_DEPTH;
  const position = geometry.getAttribute("position");
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const r = Math.hypot(x, z);
    if (Math.abs(r - spec.radius) > EPSILON || y > knurlTop + EPSILON) continue;
    const angle = Math.atan2(z, x);
    const scale = (r - depth * Math.abs(Math.sin((angle * ridges) / 2))) / r;
    position.setXYZ(index, x * scale, y, z * scale);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  addTangents(geometry);
}

export function buildKnob(spec: KnobSpec): BufferGeometry {
  const { profile, knurlTop } = knobProfile(spec);
  const ridges = spec.ridges ?? 0;
  const geometry = buildLathe(profile, ridges > 0 ? ridges * SEGMENTS_PER_RIDGE : SMOOTH_SEGMENTS);
  if (ridges > 0) cutKnurl(geometry, spec, knurlTop);
  return geometry;
}
