"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, type RefObject } from "react";
import { MathUtils } from "three";

import type { HeroMotionInput } from "./hero-motion";

/** Share of the viewport height below which a figure that starts low begins its exit. */
const EXIT_LINE_SHARE = 0.2;

/**
 * Feeds the hero choreography from the page: where a mouse or pen points (touch is ignored: a
 * finger on the glass is scrolling, not pointing) and how far the hero has scrolled away. Values
 * are written into `inputRef`, which the scene reads every frame, and a frame is requested only when
 * something changed, so an untouched page draws nothing new.
 */
export function useHeroInput(figure: RefObject<HTMLElement | null>, inputRef: RefObject<HeroMotionInput>, isEnabled: boolean) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const element = figure.current;
    if (!element || !isEnabled) return;
    const state = inputRef.current;

    // How far the figure has risen past the line where it starts to leave, in figure heights. The
    // line is the figure's own top with the page unscrolled, or a fifth of the way down the
    // viewport when the figure starts lower (a tall tablet scrolls it fully into view first).
    const measureExit = () => {
      const rect = element.getBoundingClientRect();
      const restingTop = rect.top + Math.max(window.scrollY, 0);
      const leavingLine = Math.min(restingTop, window.innerHeight * EXIT_LINE_SHARE);
      const exit = MathUtils.clamp((leavingLine - rect.top) / Math.max(rect.height, 1), 0, 1);
      if (Math.abs(exit - state.exit) < 1e-4) return;
      state.exit = exit;
      invalidate();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = element.getBoundingClientRect();
      state.pointerX = MathUtils.clamp((event.clientX - (rect.left + rect.width / 2)) / (window.innerWidth / 2), -1, 1);
      state.pointerY = MathUtils.clamp((event.clientY - (rect.top + rect.height / 2)) / (window.innerHeight / 2), -1, 1);
      invalidate();
    };
    const onPointerAway = () => {
      if (state.pointerX === 0 && state.pointerY === 0) return;
      state.pointerX = 0;
      state.pointerY = 0;
      invalidate();
    };

    const root = document.documentElement;
    measureExit();
    window.addEventListener("scroll", measureExit, { passive: true });
    window.addEventListener("resize", measureExit);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", onPointerAway);
    root.addEventListener("pointerleave", onPointerAway);
    return () => {
      window.removeEventListener("scroll", measureExit);
      window.removeEventListener("resize", measureExit);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", onPointerAway);
      root.removeEventListener("pointerleave", onPointerAway);
    };
  }, [figure, inputRef, isEnabled, invalidate]);
}
