/**
 * Centre line of a bent strip: straight runs and constant-radius bends in one plane, which is
 * exactly what bending a strip of laminate in a mould or a steel bar in a press brake produces.
 * The arc stand, the saddle of the post stand and the clamp and arm of the desk hook are all
 * strips bent along such a path.
 *
 * Canonical frame: the path lies in the X-Y plane, headings are radians counter-clockwise from +X.
 * The strip's side normal N is the heading turned a quarter turn clockwise, (sin φ, −cos φ), and
 * its width runs along +Z. A positive bend sweep turns towards +N (clockwise), a negative one away
 * from it.
 */
export type PathSegment = { kind: "line"; length: number } | { kind: "arc"; radius: number; sweep: number };

export interface PathPose {
  x: number;
  y: number;
  /** Heading, radians counter-clockwise from +X. */
  heading: number;
}

export interface PathPoint extends PathPose {
  /** Signed curvature: positive in bends that turn towards +N. */
  curvature: number;
}

interface PlacedSegment {
  segment: PathSegment;
  start: PathPose;
  /** Path distance at the start of the segment. */
  s: number;
  length: number;
}

export interface StripPath {
  segments: readonly PlacedSegment[];
  length: number;
}

function segmentLength(segment: PathSegment): number {
  return segment.kind === "line" ? segment.length : segment.radius * Math.abs(segment.sweep);
}

function poseAlong(placed: PlacedSegment, distance: number): PathPoint {
  const { segment, start } = placed;
  if (segment.kind === "line") {
    return {
      x: start.x + Math.cos(start.heading) * distance,
      y: start.y + Math.sin(start.heading) * distance,
      heading: start.heading,
      curvature: 0,
    };
  }
  const sign = segment.sweep >= 0 ? 1 : -1;
  const angle = distance / segment.radius;
  const heading = start.heading - sign * angle;
  // The bend's centre lies on the side it turns towards.
  const centerX = start.x + Math.sin(start.heading) * segment.radius * sign;
  const centerY = start.y - Math.cos(start.heading) * segment.radius * sign;
  return {
    x: centerX - Math.sin(heading) * segment.radius * sign,
    y: centerY + Math.cos(heading) * segment.radius * sign,
    heading,
    curvature: sign / segment.radius,
  };
}

export function buildStripPath(start: PathPose, segments: readonly PathSegment[]): StripPath {
  const placed: PlacedSegment[] = [];
  let pose: PathPose = start;
  let s = 0;
  for (const segment of segments) {
    const length = segmentLength(segment);
    const entry: PlacedSegment = { segment, start: pose, s, length };
    placed.push(entry);
    const end = poseAlong(entry, length);
    pose = { x: end.x, y: end.y, heading: end.heading };
    s += length;
  }
  return { segments: placed, length: s };
}

/** Pose at path distance `s`; beyond either end the path continues straight. */
export function pointAt(path: StripPath, s: number): PathPoint {
  const first = path.segments[0];
  if (!first) return { x: 0, y: 0, heading: 0, curvature: 0 };
  if (s <= 0) {
    const pose = poseAlong(first, 0);
    return { ...pose, x: pose.x + Math.cos(pose.heading) * s, y: pose.y + Math.sin(pose.heading) * s, curvature: 0 };
  }
  for (const placed of path.segments) {
    if (s <= placed.s + placed.length) return poseAlong(placed, s - placed.s);
  }
  const last = path.segments[path.segments.length - 1];
  const pose = poseAlong(last, last.length);
  const beyond = s - path.length;
  return { ...pose, x: pose.x + Math.cos(pose.heading) * beyond, y: pose.y + Math.sin(pose.heading) * beyond, curvature: 0 };
}

/** Point offset from the centre line along N (positive towards +N). */
export function offsetPoint(point: PathPoint, offset: number): [number, number] {
  return [point.x + Math.sin(point.heading) * offset, point.y - Math.cos(point.heading) * offset];
}

/** Path distances where the bends start and end, for placing rings densely inside them. */
export function bendRanges(path: StripPath): Array<{ from: number; to: number; sweep: number }> {
  return path.segments
    .filter((placed) => placed.segment.kind === "arc")
    .map((placed) => ({ from: placed.s, to: placed.s + placed.length, sweep: placed.segment.kind === "arc" ? placed.segment.sweep : 0 }));
}

/** Extent of the centre line, sampled finely (bends bulge between their end points). */
export function pathBounds(path: StripPath, samples = 400) {
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (let index = 0; index <= samples; index += 1) {
    const point = pointAt(path, (path.length * index) / samples);
    bounds.minX = Math.min(bounds.minX, point.x);
    bounds.maxX = Math.max(bounds.maxX, point.x);
    bounds.minY = Math.min(bounds.minY, point.y);
    bounds.maxY = Math.max(bounds.maxY, point.y);
  }
  return bounds;
}
