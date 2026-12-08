import { LatheGeometry, Vector2, type BufferGeometry } from "three";

import { addTangents } from "./tangents";

/** Profile point of a lathe: [radius, height] in metres, from bottom to top. */
export type LathePoint = readonly [radius: number, height: number];

/**
 * Lathe (surface of revolution around +Y) with UVs in metres: u runs around the circumference at
 * the widest radius, v along the profile. Drivers, dials, plugs and ear tips are lathes.
 */
export function buildLathe(profile: readonly LathePoint[], segments: number): BufferGeometry {
  const points = profile.map(([radius, height]) => new Vector2(Math.max(radius, 0), height));
  const geometry = new LatheGeometry(points, segments);
  const maxRadius = Math.max(...profile.map(([radius]) => radius));
  const circumference = Math.PI * 2 * maxRadius;

  const lengths = [0];
  for (let index = 1; index < points.length; index += 1) {
    lengths.push(lengths[index - 1] + points[index].distanceTo(points[index - 1]));
  }

  const uv = geometry.getAttribute("uv");
  for (let around = 0; around <= segments; around += 1) {
    for (let along = 0; along < points.length; along += 1) {
      uv.setXY(around * points.length + along, (around / segments) * circumference, lengths[along]);
    }
  }
  uv.needsUpdate = true;
  geometry.computeBoundingSphere();
  return addTangents(geometry);
}

/**
 * Rounded disc profile (a coin with soft edges): useful for hubs, LEDs and badge inlays.
 * Height runs from 0 to `thickness`.
 */
export function roundedDiscProfile(radius: number, thickness: number, edgeRadius: number, steps = 6): LathePoint[] {
  const edge = Math.min(edgeRadius, thickness / 2, radius);
  const profile: LathePoint[] = [[0, 0]];
  for (let step = 0; step <= steps; step += 1) {
    const angle = (step / steps) * (Math.PI / 2);
    profile.push([radius - edge + Math.sin(angle) * edge, edge - Math.cos(angle) * edge]);
  }
  for (let step = 0; step <= steps; step += 1) {
    const angle = (step / steps) * (Math.PI / 2);
    profile.push([radius - edge + Math.cos(angle) * edge, thickness - edge + Math.sin(angle) * edge]);
  }
  profile.push([0, thickness]);
  return profile;
}
