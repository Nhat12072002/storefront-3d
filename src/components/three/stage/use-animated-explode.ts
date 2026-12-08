"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useRef, useState } from "react";

import { stepSpring, type Spring } from "./orbit-rig";

/** Seconds the explode spring takes to cover most of the way. */
const EXPLODE_SMOOTH_TIME = 0.42;
/** Models re-render when the eased value moved by this much (keeps React work per frame small). */
const RENDER_STEP = 1 / 240;
const SETTLED = 1e-4;
/** Longest frame step fed to springs, so a tab that wakes up does not jump. */
export const MAX_FRAME_DELTA = 1 / 30;

/**
 * Eases a model's explode amount toward `goal` and returns the value to render. Models take
 * explode as a React prop, so the eased value goes through state, but only in RENDER_STEP steps.
 * While `isEnabled` is false (still measuring) the value rests at `goal` without animating.
 */
export function useAnimatedExplode(goal: number, isEnabled: boolean): number {
  const invalidate = useThree((state) => state.invalidate);
  const spring = useRef<Spring>({ value: goal, velocity: 0 });
  const [rendered, setRendered] = useState(goal);

  useFrame((_, delta) => {
    const current = spring.current;
    if (!isEnabled) {
      current.value = goal;
      current.velocity = 0;
      return;
    }
    const isSettled = Math.abs(current.value - goal) < SETTLED && Math.abs(current.velocity) < SETTLED;
    if (isSettled) {
      if (rendered !== goal) setRendered(goal);
      return;
    }
    stepSpring(current, goal, EXPLODE_SMOOTH_TIME, Math.min(delta, MAX_FRAME_DELTA));
    if (Math.abs(current.value - rendered) >= RENDER_STEP) setRendered(Math.min(Math.max(current.value, 0), 1));
    invalidate();
  });

  return isEnabled ? rendered : goal;
}
