import { clampRadius, type RectOutline, type SampledOutline } from "../../geometry/rect-outline";

/**
 * Cross-section of the cloth (or perforated metal) wrapped round the front of the bar, in section
 * coordinates (x = front, y = up). It runs counter-clockwise from a seam on the underside, round
 * the lower front edge, up the front, round the upper front edge and back to a seam on the top.
 * At each seam the cloth rolls over a small radius and disappears into the groove between the wrap
 * and the body, the way upholstery is tucked into a frame: that roll is what makes the wrap read as
 * cloth stretched over a form rather than a printed texture.
 *
 * Every section has the same number of samples whatever its offset, so sections of different
 * offsets (the cloth drawn in towards the end caps) loft vertex for vertex.
 */
export interface WrapSection {
  /** Body cross-section the wrap lies on. */
  outline: RectOutline;
  /** Distance of the wrap's surface from the body. */
  offset: number;
  /** Section x of the seams on the underside and on the top. */
  bottomSeam: number;
  topSeam: number;
  /** Radius of the roll into each seam and how far the cloth runs into the groove. */
  roll: number;
  tuck: number;
}

const ROLL_STEPS = 6;
const CORNER_STEPS = 14;
const QUARTER_TURN = Math.PI / 2;

class SectionWriter {
  readonly result: SampledOutline;
  private index = 0;

  constructor(count: number) {
    this.result = { count, x: new Float64Array(count), y: new Float64Array(count), nx: new Float64Array(count), ny: new Float64Array(count), s: new Float64Array(count) };
  }

  push(x: number, y: number, nx: number, ny: number) {
    const { result, index } = this;
    result.x[index] = x;
    result.y[index] = y;
    result.nx[index] = nx;
    result.ny[index] = ny;
    if (index > 0) result.s[index] = result.s[index - 1] + Math.hypot(x - result.x[index - 1], y - result.y[index - 1]);
    this.index += 1;
  }

  /** Arc around (cx, cy), from angle `from` to `to` (radians), normals pointing away from the centre. */
  arc(cx: number, cy: number, radius: number, from: number, to: number, steps: number) {
    for (let step = 0; step <= steps; step += 1) {
      const angle = from + ((to - from) * step) / steps;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      this.push(cx + radius * cos, cy + radius * sin, cos, sin);
    }
  }
}

export function wrapSampleCount(): number {
  return 2 * (ROLL_STEPS + 1) + 2 * (CORNER_STEPS + 1) + 2;
}

export function sampleWrapSection({ outline, offset, bottomSeam, topSeam, roll, tuck }: WrapSection): SampledOutline {
  const writer = new SectionWriter(wrapSampleCount());
  const radius = clampRadius(outline);
  const cornerX = outline.halfWidth - radius;
  const cornerY = outline.halfHeight - radius;
  const bottom = -outline.halfHeight - offset;
  const top = outline.halfHeight + offset;
  const outer = radius + offset;
  // Underside seam: out of the groove (facing back), round the roll onto the underside.
  writer.push(bottomSeam, bottom + roll + tuck, -1, 0);
  writer.arc(bottomSeam + roll, bottom + roll, roll, Math.PI, Math.PI + QUARTER_TURN, ROLL_STEPS);
  // Lower front edge, the front face (one straight span) and the upper front edge.
  writer.arc(cornerX, -cornerY, outer, -QUARTER_TURN, 0, CORNER_STEPS);
  writer.arc(cornerX, cornerY, outer, 0, QUARTER_TURN, CORNER_STEPS);
  // Top seam: along the top, round the roll and down into the groove.
  writer.arc(topSeam + roll, top - roll, roll, QUARTER_TURN, Math.PI, ROLL_STEPS);
  writer.push(topSeam, top - roll - tuck, -1, 0);
  return writer.result;
}
