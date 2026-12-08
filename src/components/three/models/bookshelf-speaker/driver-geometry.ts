import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";

/**
 * Loudspeaker drivers as seen on a baffle, built as lathes around +Y and turned to face +Z.
 * The baffle surface is z = 0: trim rings and waveguide flanges sit on it, cones and domes are
 * recessed behind it. Proportions follow real 25 mm domes and 130–200 mm paper-cone drivers.
 */
const SEGMENTS = 96;
const ARC_STEPS = 6;
const QUARTER_TURN = Math.PI / 2;

const WOOFER = {
  ringShare: 0.1,
  ringHeight: 0.0032,
  ringEdge: 0.0011,
  lipDepth: 0.0016,
  surroundShare: 0.078,
  surroundSquash: 0.85,
  coneDepthShare: 0.3,
  coneCurve: 1.35,
  capShare: 0.34,
  capRiseShare: 0.36,
  screwRadius: 0.0021,
  screwHeight: 0.0011,
  screwCount: 4,
} as const;

const TWEETER = {
  flangeHeight: 0.0028,
  flangeEdge: 0.001,
  depthShare: 0.21,
  flare: 2.2,
  domeRadius: 0.0125,
  domeRiseShare: 0.62,
  roll: 0.0014,
  trimWidth: 0.0026,
  trimHeight: 0.0017,
} as const;

/** Points on a circular (optionally squashed) arc in the profile plane, angles in radians. */
function arc(centerRadius: number, centerHeight: number, radius: number, from: number, to: number, squash = 1): LathePoint[] {
  const points: LathePoint[] = [];
  for (let step = 0; step <= ARC_STEPS; step += 1) {
    const angle = from + ((to - from) * step) / ARC_STEPS;
    points.push([centerRadius + Math.cos(angle) * radius, centerHeight + Math.sin(angle) * radius * squash]);
  }
  return points;
}

/** Spherical cap from its rim (radius `rim` at height `base`) to the pole. */
function sphericalCap(rim: number, base: number, rise: number): LathePoint[] {
  const sphere = (rim ** 2 + rise ** 2) / (2 * rise);
  const center = base + rise - sphere;
  return arc(0, center, sphere, Math.acos(Math.min(rim / sphere, 1)), QUARTER_TURN);
}

/** Lathe turned so its axis (+Y) points at the listener (+Z). */
function facing(profile: readonly LathePoint[], segments = SEGMENTS): BufferGeometry {
  return buildLathe(profile, segments).rotateX(QUARTER_TURN);
}

export interface WooferGeometries {
  ring: BufferGeometry;
  surround: BufferGeometry;
  cone: BufferGeometry;
  cap: BufferGeometry;
  screws: BufferGeometry;
}

/** Cone driver with its trim ring; `radius` is the outer radius of the ring. */
export function buildWooferGeometries(radius: number): WooferGeometries {
  const inner = radius * (1 - WOOFER.ringShare);
  const { ringHeight: height, ringEdge: edge, lipDepth: lip } = WOOFER;
  const ring: LathePoint[] = [
    [radius, 0],
    ...arc(radius - edge, height - edge, edge, 0, QUARTER_TURN),
    ...arc(inner + edge, height - edge, edge, QUARTER_TURN, Math.PI),
    [inner, -lip],
  ];
  const roll = radius * WOOFER.surroundShare;
  const rollOuter = inner - 0.0015;
  const coneRadius = rollOuter - roll * 2;
  const surround: LathePoint[] = [[inner, -lip], ...arc(rollOuter - roll, -lip, roll, 0, Math.PI, WOOFER.surroundSquash)];
  const capRadius = coneRadius * WOOFER.capShare;
  const coneDepth = coneRadius * WOOFER.coneDepthShare;
  const cone: LathePoint[] = [];
  for (let step = 0; step <= 10; step += 1) {
    const t = step / 10;
    cone.push([coneRadius - (coneRadius - capRadius) * t, -lip - coneDepth * t ** WOOFER.coneCurve]);
  }
  const screw = facing(roundedDiscProfile(WOOFER.screwRadius, WOOFER.screwHeight, WOOFER.screwHeight * 0.8), 20);
  const screwRing = (radius + inner) / 2;
  const screws = mergeGeometries(
    Array.from({ length: WOOFER.screwCount }, (_, index) => {
      const angle = QUARTER_TURN / 2 + (index * Math.PI * 2) / WOOFER.screwCount;
      return screw.clone().translate(Math.cos(angle) * screwRing, Math.sin(angle) * screwRing, height - 0.0002);
    }),
  );
  screw.dispose();
  return {
    ring: facing(ring),
    surround: facing(surround),
    cone: facing(cone),
    cap: facing(sphericalCap(capRadius, -lip - coneDepth, capRadius * WOOFER.capRiseShare)),
    screws,
  };
}

export interface TweeterGeometries {
  waveguide: BufferGeometry;
  trim: BufferGeometry;
  surround: BufferGeometry;
  dome: BufferGeometry;
}

/** Dome tweeter in a shallow waveguide; `radius` is the waveguide's outer radius. */
export function buildTweeterGeometries(radius: number): TweeterGeometries {
  const { flangeHeight: height, flangeEdge: edge, domeRadius, roll } = TWEETER;
  const throat = domeRadius + roll * 2 + 0.0008;
  const depth = radius * TWEETER.depthShare;
  const waveguide: LathePoint[] = [[radius, 0], ...arc(radius - edge, height - edge, edge, 0, QUARTER_TURN)];
  for (let step = 1; step <= 14; step += 1) {
    const t = step / 14;
    waveguide.push([radius - edge - (radius - edge - throat) * t, height - (height + depth) * t ** TWEETER.flare]);
  }
  waveguide.push([throat, -depth - 0.0012]);
  const base = -depth - 0.0012;
  const trimOuter = radius + TWEETER.trimWidth;
  const trim: LathePoint[] = [
    [trimOuter, 0],
    ...arc(trimOuter - 0.0007, TWEETER.trimHeight - 0.0007, 0.0007, 0, QUARTER_TURN),
    [radius + 0.0001, TWEETER.trimHeight],
    [radius + 0.0001, 0],
  ];
  // A flat glue flange, then the half-roll that ends exactly at the dome's rim.
  const flange = throat - 0.0008;
  const surround: LathePoint[] = [[throat, base], ...arc(flange - roll, base, roll, 0, Math.PI)];
  return {
    waveguide: facing(waveguide),
    trim: facing(trim),
    surround: facing(surround),
    dome: facing(sphericalCap(domeRadius, base, domeRadius * TWEETER.domeRiseShare)),
  };
}

/** Radius of the hole a driver needs in the baffle face (hidden under its ring or flange). */
export function driverHoleRadius(kind: "tweeter" | "cone", radius: number): number {
  if (kind === "tweeter") return radius - TWEETER.flangeEdge * 2;
  return radius * (1 - WOOFER.ringShare) + 0.0025;
}
