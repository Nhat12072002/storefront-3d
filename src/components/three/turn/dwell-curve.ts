/**
 * One turn's curve from scroll to angle. The visitor scrolls through a pinned track (progress 0 to
 * 1) and the product turns once round, stopping at each part worth a look: a stop holds its angle
 * for its `dwell` share of the progress, and the moves between stops share what is left equally,
 * each eased with smootherstep so the turn leaves and lands on a stop without a jolt.
 *
 * Pure arithmetic with no three.js, so the page's own scroll driver (in the first-load bundle) and
 * the live canvas read the same curve.
 */

export interface TurnStop {
  /** Degrees from the hero heading, increasing through the turn (0 first, 360 last). */
  theta: number;
  /** Camera elevation held at this stop, degrees. */
  elevation: number;
  /** Share of the whole progress the turn rests at this stop. */
  dwell: number;
}

export interface TurnSample {
  /** Degrees from the hero heading, 0..360. */
  theta: number;
  /** Degrees above the horizon. */
  elevation: number;
  /** Index of the stop whose chapter shows: switches at each move's midpoint. */
  chapter: number;
  /** 1 = the poster framing (the hero still), 0 = the constant turn framing; eased across the first and last moves. */
  posterWeight: number;
}

/** Smootherstep (Perlin): zero first and second derivatives at both ends. */
export function smootherstep(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** The t in 0..1 whose smootherstep is `value`; smootherstep is monotone, so a bisection settles it. */
function inverseSmootherstep(value: number): number {
  const goal = Math.min(Math.max(value, 0), 1);
  let low = 0;
  let high = 1;
  for (let step = 0; step < 48; step += 1) {
    const mid = (low + high) / 2;
    if (smootherstep(mid) < goal) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Where each stop's dwell starts and ends on the progress axis; a move fills the gap after each dwell. */
interface TurnLayout {
  dwellStart: number[];
  dwellEnd: number[];
  moveLength: number;
}

const layouts = new WeakMap<readonly TurnStop[], TurnLayout>();

function layoutOf(stops: readonly TurnStop[]): TurnLayout {
  const cached = layouts.get(stops);
  if (cached) return cached;
  const dwellTotal = stops.reduce((sum, stop) => sum + stop.dwell, 0);
  const moveLength = stops.length > 1 ? Math.max(1 - dwellTotal, 0) / (stops.length - 1) : 0;
  const dwellStart: number[] = [];
  const dwellEnd: number[] = [];
  let cursor = 0;
  stops.forEach((stop, index) => {
    dwellStart.push(cursor);
    cursor += stop.dwell;
    dwellEnd.push(cursor);
    if (index < stops.length - 1) cursor += moveLength;
  });
  const layout = { dwellStart, dwellEnd, moveLength };
  layouts.set(stops, layout);
  return layout;
}

/** Poster weight while moving from stop `move` to the next, at eased position `eased`. */
function moveWeight(move: number, eased: number, stopCount: number): number {
  const leavingPoster = move === 0 ? 1 - eased : 0;
  const returningToPoster = move === stopCount - 2 ? eased : 0;
  return leavingPoster + returningToPoster;
}

/** The angle, elevation, chapter and framing at a scroll progress. Allocation free with `out`. */
export function sampleTurn(progress: number, stops: readonly TurnStop[], out: TurnSample = { theta: 0, elevation: 0, chapter: 0, posterWeight: 1 }): TurnSample {
  const last = stops.length - 1;
  if (last < 0) {
    out.theta = 0;
    out.elevation = 0;
    out.chapter = 0;
    out.posterWeight = 1;
    return out;
  }
  const p = Math.min(Math.max(progress, 0), 1);
  const { dwellStart, dwellEnd, moveLength } = layoutOf(stops);

  for (let index = 0; index <= last; index += 1) {
    const stop = stops[index];
    const isInDwell = p <= dwellEnd[index] || index === last;
    if (isInDwell && p >= dwellStart[index] - 1e-12) {
      out.theta = stop.theta;
      out.elevation = stop.elevation;
      out.chapter = index;
      out.posterWeight = index === 0 || index === last ? 1 : 0;
      return out;
    }
    const moveEnd = dwellEnd[index] + moveLength;
    if (index < last && p < moveEnd) {
      const next = stops[index + 1];
      const t = moveLength > 0 ? (p - dwellEnd[index]) / moveLength : 1;
      const eased = smootherstep(t);
      out.theta = stop.theta + (next.theta - stop.theta) * eased;
      out.elevation = stop.elevation + (next.elevation - stop.elevation) * eased;
      out.chapter = t < 0.5 ? index : index + 1;
      out.posterWeight = moveWeight(index, eased, stops.length);
      return out;
    }
  }
  return out;
}

/**
 * The progress at which the turn shows `theta`: a stop's angle maps to the middle of its dwell (so
 * a jump to it lands well inside the rest, not on its edge), any other angle to the one point of
 * its move. Angles outside the turn clamp to its ends.
 */
export function progressForTheta(theta: number, stops: readonly TurnStop[]): number {
  const last = stops.length - 1;
  if (last < 0) return 0;
  const { dwellStart, dwellEnd, moveLength } = layoutOf(stops);
  const first = stops[0].theta;
  const end = stops[last].theta;
  const angle = Math.min(Math.max(theta, first), end);

  for (let index = 0; index <= last; index += 1) {
    if (Math.abs(angle - stops[index].theta) < 1e-9) return (dwellStart[index] + dwellEnd[index]) / 2;
  }
  for (let index = 0; index < last; index += 1) {
    const from = stops[index].theta;
    const to = stops[index + 1].theta;
    if (angle > from && angle < to) {
      const t = inverseSmootherstep((angle - from) / (to - from));
      return dwellEnd[index] + t * moveLength;
    }
  }
  return angle <= first ? 0 : 1;
}

/** Angle of the next stop after `theta` (direction 1) or before it (-1), clamped to the ends of the turn. */
export function adjacentStopTheta(theta: number, stops: readonly TurnStop[], direction: 1 | -1): number {
  if (stops.length === 0) return theta;
  // A degree of slack, so standing just short of a stop (a spring still landing) does not skip it.
  const SLACK = 0.5;
  if (direction > 0) {
    const next = stops.find((stop) => stop.theta > theta + SLACK);
    return next ? next.theta : stops[stops.length - 1].theta;
  }
  for (let index = stops.length - 1; index >= 0; index -= 1) {
    if (stops[index].theta < theta - SLACK) return stops[index].theta;
  }
  return stops[0].theta;
}

/** Index of the stop nearest `theta`: the chapter a still or a label belongs to. */
export function nearestStop(theta: number, stops: readonly TurnStop[]): number {
  let best = 0;
  let bestDistance = Infinity;
  stops.forEach((stop, index) => {
    const distance = Math.abs(stop.theta - theta);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}
