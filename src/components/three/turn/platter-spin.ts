/**
 * The TT-1's platter at its real speeds. The page's speed control and the live scene share these
 * names and numbers; the scene steps the spin in its frame loop and turns the model's
 * `group name="platter"` (models/turntable/platter.tsx), which holds the platter, mat, spindle and
 * record around the spindle axis.
 *
 * Everything in that group is round about its axis, so spinning it never moves a shadow: no
 * shadow update is ever asked for, and the frames cost no shadow pass. Free of three.js.
 */

export const PLATTER_SPEEDS = ["stop", "33", "45"] as const;
export type PlatterSpeed = (typeof PLATTER_SPEEDS)[number];

/** Angular speed of each setting, radians a second: 33⅓ rpm and 45 rpm. */
export const PLATTER_RADIANS_PER_SECOND: Record<PlatterSpeed, number> = {
  stop: 0,
  "33": ((100 / 3) * 2 * Math.PI) / 60,
  "45": (45 * 2 * Math.PI) / 60,
};

/** A belt brings the platter up to speed briskly and lets it coast down slowly. */
const SPIN_UP_TIME = 0.6;
const SPIN_DOWN_TIME = 1.2;
/** Below this the platter counts as stopped (radians a second). */
const STOPPED = 1e-3;

export interface PlatterSpin {
  /** Current angular speed, radians a second. */
  omega: number;
  /** Rate of change of omega (the spring's velocity). */
  acceleration: number;
}

export function createPlatterSpin(): PlatterSpin {
  return { omega: 0, acceleration: 0 };
}

/**
 * Eases the speed toward its setting (a critically damped spring, the camera rig's curve) and
 * returns the angle to turn the platter by this frame, radians: negative, because a record turns
 * clockwise seen from above.
 */
export function stepPlatterSpin(spin: PlatterSpin, speed: PlatterSpeed, delta: number): number {
  const goal = PLATTER_RADIANS_PER_SECOND[speed];
  const smoothTime = goal >= spin.omega ? SPIN_UP_TIME : SPIN_DOWN_TIME;
  const omega = 2 / smoothTime;
  const x = omega * delta;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = spin.omega - goal;
  const temp = (spin.acceleration + omega * change) * delta;
  spin.acceleration = (spin.acceleration - omega * temp) * decay;
  spin.omega = goal + (change + temp) * decay;
  if (goal === 0 && Math.abs(spin.omega) < STOPPED && Math.abs(spin.acceleration) < STOPPED) {
    spin.omega = 0;
    spin.acceleration = 0;
  }
  return -spin.omega * delta;
}
