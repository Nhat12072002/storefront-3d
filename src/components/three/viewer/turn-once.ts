/**
 * Turn once: the live view takes the product all the way round, once, slowly, on request. It eases
 * in and out (smootherstep), so it starts and lands without a jolt and ends exactly where it began.
 * The camera writes it into the orbit input's turn every frame; a press on the stage, a key, an
 * angle or the Stop turning button ends it. Free of three.js; no allocation per frame.
 */

/** One revolution takes this long: slow enough to look at every side. */
export const TURN_ONCE_SECONDS = 12;

const TURN = 2 * Math.PI;

export interface TurnOnce {
  /** The turn it started from, radians. */
  readonly from: number;
  /** Seconds played. */
  elapsed: number;
  /** The turn now, radians: `from` plus up to one revolution. */
  azimuth: number;
}

export function startTurnOnce(from: number): TurnOnce {
  return { from, elapsed: 0, azimuth: from };
}

function smootherstep(progress: number): number {
  return progress * progress * progress * (progress * (progress * 6 - 15) + 10);
}

/** Plays `delta` more seconds into `turn.azimuth`; false once it is a full turn on, back where it began. */
export function stepTurnOnce(turn: TurnOnce, delta: number): boolean {
  turn.elapsed = Math.min(turn.elapsed + Math.max(delta, 0), TURN_ONCE_SECONDS);
  const progress = turn.elapsed / TURN_ONCE_SECONDS;
  turn.azimuth = turn.from + TURN * smootherstep(progress);
  return progress < 1;
}

/** Its speed now, radians per second: stopped midway, the product carries it into a short coast. */
export function turnOnceVelocity(turn: TurnOnce): number {
  const progress = turn.elapsed / TURN_ONCE_SECONDS;
  return (TURN * 30 * progress * progress * (1 - progress) * (1 - progress)) / TURN_ONCE_SECONDS;
}
