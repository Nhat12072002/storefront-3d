/**
 * Shared by the hero figure (DOM) and its live scene (WebGL). Kept free of three.js so the page
 * can import it without pulling the 3D bundle in before the live view is wanted.
 */

/**
 * How far the live canvas reaches past the square still on every side, as a share of its width.
 * The camera widens its lens by the same amount, so the still's square sits exactly in the middle
 * of the canvas and the product can turn and open without meeting an edge.
 */
export const HERO_CANVAS_BLEED = 0.1;

/** How many times wider the canvas lens is than the still's. */
export const HERO_LENS_WIDEN = 1 + 2 * HERO_CANVAS_BLEED;

/** Where a callout's dot sits on the still, in percent of the square picture. */
export interface CalloutPoint {
  x: number;
  y: number;
}
