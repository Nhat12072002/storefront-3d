import type { LathePoint } from "../../geometry/lathe";

/**
 * Lathe profiles authored the way a turned or moulded part is dimensioned on a drawing: corner
 * points with a fillet radius each. Every filleted corner becomes a tangent arc, so silhouettes
 * shade with soft continuous highlights instead of creases (three's lathe averages the normals of
 * the two segments at a vertex, which smears a sharp corner into a dark band).
 */
export type FilletPoint = readonly [radius: number, height: number, fillet?: number];

const ARC_STEPS = 8;
const EPSILON = 1e-9;
/** A fillet may use at most this share of each neighbouring segment (two fillets never overlap). */
const MAX_SEGMENT_SHARE = 0.5;

function unit(x: number, y: number): readonly [number, number, number] {
  const length = Math.hypot(x, y);
  return length < EPSILON ? [0, 0, 0] : [x / length, y / length, length];
}

/** Tangent arc replacing corner `point` between `previous` and `next`, or the bare corner. */
function filletCorner(previous: FilletPoint, point: FilletPoint, next: FilletPoint, steps: number): LathePoint[] {
  const [r, h, fillet = 0] = point;
  const [ux, uy, lu] = unit(previous[0] - r, previous[1] - h);
  const [vx, vy, lv] = unit(next[0] - r, next[1] - h);
  const angle = Math.acos(Math.min(Math.max(ux * vx + uy * vy, -1), 1));
  if (fillet <= 0 || lu < EPSILON || lv < EPSILON || angle < EPSILON || Math.PI - angle < 1e-6) return [[r, h]];
  const half = angle / 2;
  const tangent = Math.min(fillet / Math.tan(half), Math.min(lu, lv) * MAX_SEGMENT_SHARE);
  const radius = tangent * Math.tan(half);
  const [bx, by] = unit(ux + vx, uy + vy);
  const centerDistance = radius / Math.sin(half);
  const cx = r + bx * centerDistance;
  const cy = h + by * centerDistance;
  const start = Math.atan2(h + uy * tangent - cy, r + ux * tangent - cx);
  let sweep = Math.atan2(h + vy * tangent - cy, r + vx * tangent - cx) - start;
  if (sweep > Math.PI) sweep -= Math.PI * 2;
  if (sweep < -Math.PI) sweep += Math.PI * 2;
  const arc: LathePoint[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const theta = start + (sweep * step) / steps;
    arc.push([cx + Math.cos(theta) * radius, cy + Math.sin(theta) * radius]);
  }
  return arc;
}

/** Expands corner points with fillet radii into a smooth lathe profile (bottom to top). */
export function filletProfile(points: readonly FilletPoint[], steps = ARC_STEPS): LathePoint[] {
  const profile: LathePoint[] = [];
  points.forEach((point, index) => {
    const previous = points[index - 1];
    const next = points[index + 1];
    if (!previous || !next) profile.push([point[0], point[1]]);
    else profile.push(...filletCorner(previous, point, next, steps));
  });
  return profile;
}
