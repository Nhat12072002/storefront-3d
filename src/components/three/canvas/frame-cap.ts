"use client";

/** Frame rate for motion that only needs to read as smooth, such as a spinning platter. */
export const DEFAULT_FRAME_CAP_FPS = 30;

/**
 * Drives a demand-mode canvas at a capped frame rate while `isOn`: for motion nothing else asks
 * frames for (a platter spinning on a still camera), without switching the canvas to an
 * "always" loop that would draw at the display's full rate. Call it inside the canvas.
 *
 * While the stage is on screen and its route active, a requestAnimationFrame loop will invalidate
 * at most `fps` times per second (never gsap.ticker, which is gone under reduced motion). For now
 * it draws nothing, so scenes can call it before the loop lands.
 */
export function useFrameCap(isOn: boolean, fps: number = DEFAULT_FRAME_CAP_FPS): void {
  void isOn;
  void fps;
}
