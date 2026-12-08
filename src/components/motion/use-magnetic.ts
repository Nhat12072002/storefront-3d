"use client";

import { useEffect, type RefObject } from "react";

import { FINE_POINTER_QUERY, prefersReducedMotion } from "@/components/motion/tokens";
import { clamp } from "@/lib/utils";

export interface MagneticOptions {
  /** Share of the pointer's distance from the centre that the element follows. */
  strength?: number;
  /** Largest offset in pixels, so the element never leaves its slot. */
  maxOffset?: number;
  isEnabled?: boolean;
}

const DEFAULT_STRENGTH = 0.28;
const DEFAULT_MAX_OFFSET_PX = 6;

/**
 * Subtle magnetic hover for primary actions: the element drifts toward the pointer while it is over
 * it and settles back when it leaves. Writes `--magnet-x` / `--magnet-y` on the element; the element's
 * own CSS turns them into a transform with a transition (see buttonStyles). Fine pointers only, never
 * under reduced motion.
 */
export function useMagnetic<T extends HTMLElement>(ref: RefObject<T | null>, options: MagneticOptions = {}): void {
  const { strength = DEFAULT_STRENGTH, maxOffset = DEFAULT_MAX_OFFSET_PX, isEnabled = true } = options;

  useEffect(() => {
    const element = ref.current;
    if (!element || !isEnabled) return;
    if (!window.matchMedia(FINE_POINTER_QUERY).matches || prefersReducedMotion()) return;

    let frameId = 0;
    const write = (x: number, y: number) => {
      element.style.setProperty("--magnet-x", `${x}px`);
      element.style.setProperty("--magnet-y", `${y}px`);
    };
    const handleMove = (event: PointerEvent) => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        const rect = element.getBoundingClientRect();
        const x = clamp((event.clientX - (rect.left + rect.width / 2)) * strength, -maxOffset, maxOffset);
        const y = clamp((event.clientY - (rect.top + rect.height / 2)) * strength, -maxOffset, maxOffset);
        write(x, y);
      });
    };
    const handleLeave = () => {
      cancelAnimationFrame(frameId);
      write(0, 0);
    };

    element.addEventListener("pointermove", handleMove);
    element.addEventListener("pointerleave", handleLeave);
    return () => {
      cancelAnimationFrame(frameId);
      element.removeEventListener("pointermove", handleMove);
      element.removeEventListener("pointerleave", handleLeave);
      element.style.removeProperty("--magnet-x");
      element.style.removeProperty("--magnet-y");
    };
  }, [ref, strength, maxOffset, isEnabled]);
}
