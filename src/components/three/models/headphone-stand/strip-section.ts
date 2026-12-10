/**
 * Cross-sections of a bent strip (see strip-geometry.ts): a rounded rectangle whose size follows
 * the strip's taper and the finish at its two ends (corners rounded in plan, edges eased).
 */

/** One value for both ends of a strip, or [start, end] when the two ends are finished differently. */
export type EndValue = number | readonly [start: number, end: number];

export interface SectionSpec {
  /** Path distances covered by the strip. */
  from: number;
  to: number;
  /** Full width across the path, metres (a function for tapered strips). */
  width: number | ((s: number) => number);
  thickness: number;
  /** Radius of the four long edges. */
  edgeRadius: number;
  /**
   * Round-over of every edge at the two ends. Keep it no larger than the edge radius: the round-
   * overs then meet in a ball corner instead of a pinched mitre.
   */
  endRadius: EndValue;
  /** Plan radius of the corners at the two ends. */
  cornerRadius: EndValue;
}

export interface Section {
  halfWidth: number;
  halfHeight: number;
  radius: number;
}

export const QUARTER = Math.PI / 2;
const EIGHTH = Math.PI / 4;
/** Rings across each end's round-over and plan corner. */
export const END_STEPS = 8;
/** Section samples per 45° of edge radius. */
const CORNER_STEPS = 3;
export const PART_SAMPLES = 2 * (CORNER_STEPS + 1);
/** Centre angles of the four section parts: +B edge, +N face, −B edge, −N face. */
export const PART_CENTERS = [0, QUARTER, Math.PI, 3 * QUARTER] as const;
/** Per sample: local x, y, normal x, y, section coordinate. */
export const SAMPLE_STRIDE = 5;
const MIN_SIZE = 0.00005;

function quarterInset(radius: number, distance: number): number {
  const rest = radius - distance;
  return radius - Math.sqrt(Math.max(radius * radius - rest * rest, 0));
}

export function atEnd(value: EndValue, isStart: boolean): number {
  if (typeof value === "number") return value;
  return isStart ? value[0] : value[1];
}

export function sectionAt(spec: SectionSpec, s: number): Section {
  const isStart = s - spec.from <= spec.to - s;
  const distance = isStart ? s - spec.from : spec.to - s;
  const width = typeof spec.width === "number" ? spec.width : spec.width(s);
  const corner = atEnd(spec.cornerRadius, isStart);
  const round = atEnd(spec.endRadius, isStart);
  const plan = corner > 0 && distance < corner ? quarterInset(corner, distance) : 0;
  const ease = round > 0 && distance < round ? quarterInset(round, distance) : 0;
  const halfWidth = Math.max(width / 2 - plan - ease, MIN_SIZE);
  const halfHeight = Math.max(spec.thickness / 2 - ease, MIN_SIZE);
  return { halfWidth, halfHeight, radius: Math.min(Math.max(spec.edgeRadius - ease, MIN_SIZE), halfWidth, halfHeight) };
}

/** Samples of the four parts, counter-clockwise, each part from −45° to +45° round its centre. */
export function sampleSection(section: Section): Float64Array {
  const { halfWidth, halfHeight, radius } = section;
  const cx = halfWidth - radius;
  const cy = halfHeight - radius;
  const samples = new Float64Array(PART_CENTERS.length * PART_SAMPLES * SAMPLE_STRIDE);
  let offset = 0;
  PART_CENTERS.forEach((center, part) => {
    const flatHalf = part % 2 === 0 ? cy : cx;
    for (const half of [-1, 1]) {
      const cornerAngle = center + half * EIGHTH;
      const sx = Math.sign(Math.cos(cornerAngle));
      const sy = Math.sign(Math.sin(cornerAngle));
      for (let step = 0; step <= CORNER_STEPS; step += 1) {
        const beta = half < 0 ? -EIGHTH + (step / CORNER_STEPS) * EIGHTH : (step / CORNER_STEPS) * EIGHTH;
        const angle = center + beta;
        const coordinate = half * (flatHalf + radius * Math.abs(beta));
        samples.set([sx * cx + radius * Math.cos(angle), sy * cy + radius * Math.sin(angle), Math.cos(angle), Math.sin(angle), coordinate], offset);
        offset += SAMPLE_STRIDE;
      }
    }
  });
  return samples;
}
