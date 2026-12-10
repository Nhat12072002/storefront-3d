/**
 * Motion tokens for JavaScript (GSAP, motion, requestAnimationFrame). They mirror the CSS tokens in
 * src/app/globals.css (`--ease-*`, `--transition-duration-*`); change both together.
 */

export type CubicBezier = [number, number, number, number];

/** Durations in seconds (GSAP and motion take seconds). */
export const DURATION = {
  fast: 0.14,
  base: 0.24,
  slow: 0.42,
  reveal: 1,
  draw: 1.4,
} as const;

/** Cubic-bezier curves, same values as the CSS `--ease-*` tokens. */
export const EASE = {
  standard: [0.2, 0, 0, 1],
  out: [0.16, 1, 0.3, 1],
  in: [0.7, 0, 0.84, 0],
  inOut: [0.65, 0, 0.35, 1],
  draw: [0.45, 0, 0.1, 1],
} as const satisfies Record<string, CubicBezier>;

/** GSAP names for the same curves (GSAP does not parse cubic-bezier strings without CustomEase). */
export const GSAP_EASE = {
  out: "expo.out",
  inOut: "power3.inOut",
  draw: "power2.inOut",
} as const;

/** Delay between consecutive lines, words or items of one reveal, in seconds. */
export const STAGGER = {
  line: 0.09,
  word: 0.035,
  item: 0.07,
} as const;

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
export const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

/** Attribute on <html> set by the root layout when the saved appearance reduces effects. */
export const MOTION_ATTRIBUTE = "data-motion";

/** True when the store's appearance asks every visitor's store to move as for reduced motion. Client only. */
export function isStoreMotionReduced(): boolean {
  return document.documentElement.getAttribute(MOTION_ATTRIBUTE) === "reduced";
}

/**
 * True when the visitor asked for reduced motion, or the store reduces effects for everyone.
 * Client only: call it in effects and handlers.
 */
export function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches || isStoreMotionReduced();
}

/**
 * True in a browser driven by automation (Playwright, WebDriver): full-page screenshots and e2e
 * tests never scroll the way a person does, so scroll-driven motion would leave them looking at
 * hidden content. Client only.
 */
export function isAutomatedBrowser(): boolean {
  return navigator.webdriver === true;
}

/** Scroll-driven motion rests in its final state: reduced motion or an automated browser. Client only. */
export function isMotionStatic(): boolean {
  return prefersReducedMotion() || isAutomatedBrowser();
}

/** easeOutExpo, the curve of `--ease-out`, for hand-written requestAnimationFrame loops. */
export function easeOutExpo(progress: number): number {
  return progress >= 1 ? 1 : 1 - Math.pow(2, -10 * progress);
}
