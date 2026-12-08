import type { gsap as GsapCore } from "gsap";
import type { SplitText as SplitTextPlugin } from "gsap/SplitText";

import { DURATION, GSAP_EASE, STAGGER } from "@/components/motion/tokens";

export interface SplitTextLibraries {
  gsap: typeof GsapCore;
  SplitText: typeof SplitTextPlugin;
}

/** GSAP and SplitText load on demand, so pages without a SplitReveal never download them. */
export async function loadSplitText(): Promise<SplitTextLibraries> {
  const [{ gsap }, { SplitText }] = await Promise.all([import("gsap"), import("gsap/SplitText")]);
  gsap.registerPlugin(SplitText);
  return { gsap, SplitText };
}

export interface PlayLinesOptions {
  /** Seconds before the first line rises. */
  delay: number;
  /** Called once the lines sit hidden in their masks, the moment the element may become visible. */
  onReady: () => void;
}

/** Class of the line wrappers; SplitText names their masks `split-line-mask` (styled in globals.css). */
const LINES_CLASS = "split-line";
const HIDDEN_Y_PERCENT = 105;

/**
 * Splits the element into lines inside masks and raises them one after another. The original
 * markup comes back when the animation ends. Returns a function that stops the animation and
 * restores the markup at once.
 */
export async function playLineReveal(
  element: HTMLElement,
  libraries: Promise<SplitTextLibraries>,
  { delay, onReady }: PlayLinesOptions,
): Promise<() => void> {
  const { gsap, SplitText } = await libraries;
  // Line breaks depend on the final font; splitting earlier would cut lines in the wrong places.
  await document.fonts.ready;

  const split = SplitText.create(element, { type: "lines", mask: "lines", linesClass: LINES_CLASS, aria: "auto" });
  gsap.set(split.lines, { yPercent: HIDDEN_Y_PERCENT });
  onReady();

  const tween = gsap.to(split.lines, {
    yPercent: 0,
    duration: DURATION.reveal,
    ease: GSAP_EASE.out,
    stagger: STAGGER.line,
    delay,
    onComplete: () => split.revert(),
  });

  return () => {
    tween.kill();
    split.revert();
  };
}
