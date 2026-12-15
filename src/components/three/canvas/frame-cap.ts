"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

import { useCanvasRuntime } from "./canvas-runtime";

/** Frame rate for motion that only needs to read as smooth, such as a spinning platter. */
export const DEFAULT_FRAME_CAP_FPS = 30;

/**
 * A refresh may come this early and still count as due: display refreshes jitter around their
 * period, and without the slack a 60 Hz screen would skip to every third refresh (20 fps).
 */
const DUE_SLACK_MS = 1.5;

/**
 * Drives a demand-mode canvas at a capped frame rate while `isOn`: for motion nothing else asks
 * frames for (a platter spinning on a still camera), without switching the canvas to an
 * "always" loop that would draw at the display's full rate. Call it inside the canvas.
 *
 * While the stage is on screen and its route active, a requestAnimationFrame loop invalidates at
 * most `fps` times per second (never gsap.ticker, which is gone under reduced motion). Anything
 * else that asks for frames (a camera spring) still gets every refresh. Off screen, in a hidden
 * tab (no animation frames) or in a hidden route (the canvas is gone) the loop does not run.
 */
export function useFrameCap(isOn: boolean, fps: number = DEFAULT_FRAME_CAP_FPS): void {
  const invalidate = useThree((state) => state.invalidate);
  const { isActive } = useCanvasRuntime();

  useEffect(() => {
    if (!isOn || !isActive || !(fps > 0)) return;
    const interval = 1000 / fps;
    let last = Number.NEGATIVE_INFINITY;
    let handle = requestAnimationFrame(function tick(now) {
      if (now - last >= interval - DUE_SLACK_MS) {
        last = now;
        invalidate();
      }
      handle = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(handle);
  }, [isOn, isActive, fps, invalidate]);
}
