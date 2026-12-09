"use client";

import { useEffect, useState } from "react";

/** Below this offset the header always shows and sits flat on the page. */
const SCROLLED_OFFSET_PX = 8;
/** The header only hides once the reader is past the first screen of the page head. */
const HIDE_AFTER_PX = 240;
/** Ignore jitter: a scroll smaller than this does not flip the direction. */
const DIRECTION_THRESHOLD_PX = 6;

export interface HeaderScrollState {
  /** Past the top of the page: the header draws its hairline. */
  isScrolled: boolean;
  /** Scrolling down, past the page head: the header slides away until the reader scrolls up. */
  isHidden: boolean;
}

/**
 * Scroll state of the sticky header. Reads window.scrollY (Lenis drives the native scroll position),
 * once per animation frame at most, and only updates React state when a flag flips.
 */
export function useHeaderScroll(): HeaderScrollState {
  const [state, setState] = useState<HeaderScrollState>({ isScrolled: false, isHidden: false });

  useEffect(() => {
    let lastY = window.scrollY;
    let frame = 0;

    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const delta = y - lastY;
      if (Math.abs(delta) < DIRECTION_THRESHOLD_PX && y > SCROLLED_OFFSET_PX) return;
      lastY = y;
      const isScrolled = y > SCROLLED_OFFSET_PX;
      const isHidden = y > HIDE_AFTER_PX && delta > 0;
      setState((current) =>
        current.isScrolled === isScrolled && current.isHidden === isHidden ? current : { isScrolled, isHidden },
      );
    };

    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return state;
}
