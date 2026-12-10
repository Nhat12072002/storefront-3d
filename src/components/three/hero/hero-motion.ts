import { MathUtils } from "three";

import { copyPose, type OrbitPose } from "../stage/orbit-rig";

/**
 * Choreography of the live home hero, as pure functions of time and input so the scene stays a
 * thin loop. Every move is a small offset from the resting pose, which is the camera of the
 * hero still, so the live view starts and ends on the picture the page painted first.
 *
 * - drift: a slow sway on two incommensurate periods, so it never visibly repeats;
 * - pointer: the product turns a few degrees toward the pointer;
 * - exit: as the hero scrolls away the product turns, the camera drops a little as the product
 *   rises up the screen, and the cups open while they are still in view to show the drivers.
 */

const DEG = Math.PI / 180;

export const HERO_MOTION = {
  /** Idle drift amplitudes (degrees) and periods (seconds). */
  driftAzimuth: 3.2,
  driftElevation: 1.1,
  driftAzimuthPeriod: 17,
  driftElevationPeriod: 11.3,
  /** Largest turn toward the pointer (degrees). */
  pointerAzimuth: 5,
  pointerElevation: 2.4,
  /** Turn and change of camera height once the hero has scrolled away (degrees). */
  exitAzimuth: 18,
  exitElevation: -4,
  /** Explode amount of the cups at full opening, and the part of the exit it happens over. */
  exitExplode: 0.5,
  exitExplodeFrom: 0.06,
  exitExplodeTo: 0.6,
  /** Share of the camera distance added with the opening, so the cups stay in frame. */
  exitDistance: 0.12,
  /** The camera never drops below this height (degrees): the ground stays a plane, not a line. */
  minElevation: 3,
  /** Callouts belong to the resting drawing: they fade out over this part of the exit. */
  calloutFadeFrom: 0.15,
  calloutFadeTo: 0.35,
  /** Seconds the camera takes to follow its goal: the lag that makes the motion feel weighted. */
  followTime: 0.6,
  /** Seconds the motion takes to fade in after the cross-fade. */
  rampTime: 1.4,
} as const;

/** What moves the hero besides time, written by the input listeners and read every frame. */
export interface HeroMotionInput {
  /** Pointer position around the hero, -1 (left, top) to 1 (right, bottom); 0 when away. */
  pointerX: number;
  pointerY: number;
  /** How far the hero has scrolled away, 0 (resting) to 1 (gone). */
  exit: number;
}

export function createHeroMotionInput(): HeroMotionInput {
  return { pointerX: 0, pointerY: 0, exit: 0 };
}

/** Ease of the turn: starts gently, so the first pixels of scroll barely move the product. */
function easeTurn(exit: number): number {
  return MathUtils.smoothstep(exit, 0, 1);
}

/** 0..1 opening of the cups for a scroll exit. */
function easeOpening(exit: number): number {
  return MathUtils.smoothstep(exit, HERO_MOTION.exitExplodeFrom, HERO_MOTION.exitExplodeTo);
}

/** Explode amount of the cups for a scroll exit. */
export function exitExplode(exit: number): number {
  return easeOpening(exit) * HERO_MOTION.exitExplode;
}

/** Opacity of the callouts for a scroll exit: shown at rest, gone once the product turns away. */
export function calloutOpacity(exit: number): number {
  return 1 - MathUtils.smoothstep(exit, HERO_MOTION.calloutFadeFrom, HERO_MOTION.calloutFadeTo);
}

/**
 * Camera goal for a moment of the choreography: the resting pose plus drift (`driftTime` seconds
 * in, scaled by `amount`), the pointer turn (scaled by `amount`) and the scroll exit.
 */
export function heroGoal(rest: OrbitPose, input: HeroMotionInput, driftTime: number, amount: number, out: OrbitPose): OrbitPose {
  copyPose(rest, out);
  const turn = easeTurn(input.exit);
  const swayAzimuth = Math.sin((driftTime / HERO_MOTION.driftAzimuthPeriod) * Math.PI * 2);
  const swayElevation = Math.sin((driftTime / HERO_MOTION.driftElevationPeriod) * Math.PI * 2 + 1.3);
  // Moving the camera left turns the product's front to the right: toward a pointer on the right.
  out.azimuth +=
    (swayAzimuth * HERO_MOTION.driftAzimuth - input.pointerX * HERO_MOTION.pointerAzimuth) * amount * DEG + turn * HERO_MOTION.exitAzimuth * DEG;
  out.elevation +=
    (swayElevation * HERO_MOTION.driftElevation + input.pointerY * HERO_MOTION.pointerElevation) * amount * DEG +
    turn * HERO_MOTION.exitElevation * DEG;
  out.elevation = Math.max(out.elevation, HERO_MOTION.minElevation * DEG);
  out.distance *= 1 + easeOpening(input.exit) * HERO_MOTION.exitDistance;
  return out;
}
