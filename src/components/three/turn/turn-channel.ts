import type { TurnSample } from "./dwell-curve";

/**
 * The one place the scroll driver (page) and the live canvas meet. The driver writes the goal the
 * scroll asks for on every scroll frame; the canvas reads it in its own frame loop and springs the
 * camera after it. A plain mutable object, never React state: a scrub writes it up to once a
 * frame, and nothing on the page should re-render for that.
 *
 * Free of three.js, so the page can hold one before the 3D chunk has loaded.
 */
export interface TurnChannel {
  /** Goal angle, degrees from the hero heading (0..360). */
  theta: number;
  /** Goal elevation, degrees. */
  elevation: number;
  /** Goal framing: 1 = the poster (the hero still), 0 = the turn framing. */
  posterWeight: number;
  /**
   * Set by the live canvas while it is mounted (demand frame loop): the driver calls it after
   * writing a new goal, so the canvas draws the frame that follows it.
   */
  invalidate: (() => void) | null;
}

export function createTurnChannel(): TurnChannel {
  return { theta: 0, elevation: 0, posterWeight: 1, invalidate: null };
}

/** Writes a sample into the channel; true when the goal changed (so a frame is worth asking for). */
export function writeTurnGoal(channel: TurnChannel, sample: TurnSample): boolean {
  const isChanged =
    channel.theta !== sample.theta || channel.elevation !== sample.elevation || channel.posterWeight !== sample.posterWeight;
  channel.theta = sample.theta;
  channel.elevation = sample.elevation;
  channel.posterWeight = sample.posterWeight;
  return isChanged;
}

/**
 * Seconds the camera takes to follow the scroll (OrbitRig smooth time). The page's instruments
 * (dial, ruler, readout) follow with the same spring, so they move with the product, not ahead of it.
 */
export const TURN_FOLLOW_TIME = 0.12;

/** Longest step fed to the spring, so a frame after a stall does not jump (as MAX_FRAME_DELTA). */
export const TURN_MAX_FRAME_DELTA = 1 / 30;

/** Below this distance and speed (degrees, degrees a second) the follower counts as arrived. */
const FOLLOW_SETTLED = 1e-3;

/** A critically damped value with its velocity: the same curve as OrbitRig's springs (stepSpring). */
export interface Follower {
  value: number;
  velocity: number;
}

/** Steps the follower toward `goal`; returns true while it still moves (snaps once it has arrived). */
export function stepFollower(follower: Follower, goal: number, smoothTime: number, delta: number): boolean {
  const omega = 2 / Math.max(smoothTime, 1e-3);
  const x = omega * delta;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = follower.value - goal;
  const temp = (follower.velocity + omega * change) * delta;
  follower.velocity = (follower.velocity - omega * temp) * decay;
  follower.value = goal + (change + temp) * decay;
  if (Math.abs(follower.value - goal) < FOLLOW_SETTLED && Math.abs(follower.velocity) < FOLLOW_SETTLED) {
    follower.value = goal;
    follower.velocity = 0;
    return false;
  }
  return true;
}
