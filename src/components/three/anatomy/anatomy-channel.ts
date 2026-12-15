/**
 * Anatomy's storyboard and the objects its page and its canvas share. Free of three.js and React,
 * so the page's client island imports it without pulling in the 3D chunk.
 *
 * `q` is the plate's passage through the viewport: 0 when its top meets the bottom of the
 * viewport, 1 when its bottom meets the top. The product rests assembled at the angle still's
 * pose, comes apart along its cup axes while the camera swings toward the front and down a
 * little, then holds; scrolling back closes it again.
 */

export const ANATOMY_STORY = {
  /** q where the explode starts and where it is complete. */
  explodeFrom: 0.2,
  explodeTo: 0.62,
  /**
   * Camera heading and height, assembled (the over-ear angle preset, the still under the canvas)
   * and taken apart (degrees). Apart, the camera swings toward the front, so the right cup's axis
   * runs across the plate and its layers stand side by side instead of in front of each other.
   * The same pose on every plate, and the exploded still's (ANATOMY_STILL_VIEW, showcase-stills),
   * so the still is the scrub's last frame.
   */
  assembled: { azimuth: 54, elevation: 22 },
  exploded: { azimuth: 30, elevation: 14 },
  /**
   * The numbered dots come in above this explode amount, and go again below the second: once
   * the layers stand apart, so no two dots crowd (the cup's layer is the last to leave).
   */
  dotsIn: 0.8,
  dotsOut: 0.72,
  /** Delay between one dot and the next as they come in (ms). */
  dotStaggerMs: 40,
  /** Seconds the camera and the explode take to follow the scroll. */
  followTime: 0.12,
} as const;

/**
 * Explode amount for a plate passage `q`: 0 assembled, 1 every layer apart. Linear in the scroll:
 * the layers ease themselves (each starts a little after the one below it and moves on a
 * smootherstep, over-ear/cup.tsx), and the camera follows on a spring, so a second ease here would
 * hold the product shut through the first half of the passage.
 */
export function anatomyExplode(q: number): number {
  const t = (q - ANATOMY_STORY.explodeFrom) / (ANATOMY_STORY.explodeTo - ANATOMY_STORY.explodeFrom);
  return Math.min(Math.max(t, 0), 1);
}

/**
 * Whether the dots show at an explode amount, given whether they showed: they come in above
 * `dotsIn` and leave below `dotsOut`, so a scroll that hovers at the threshold does not flicker.
 */
export function areDotsShown(explode: number, wereShown: boolean): boolean {
  return wereShown ? explode >= ANATOMY_STORY.dotsOut : explode >= ANATOMY_STORY.dotsIn;
}

/** Which way a part's balloon stands off its part, on its leader line. */
export type LeaderDirection = "up" | "down";

export interface PartLeader {
  direction: LeaderDirection;
  /** The leader's length in plate leader units (the `--leader` length). */
  reach: number;
}

/**
 * Balloons alternate above and below the right cup's axis, outside in, so two layers next to each
 * other never put their numbers side by side. The yoke's reaches further down, clear of the
 * baffle's; the headband's hangs inside its arch, clear of the plate's top edge. Parts not listed
 * stand theirs up at one unit.
 */
export const PART_LEADERS: Readonly<Record<string, PartLeader>> = {
  "cushion-right": { direction: "up", reach: 1 },
  "baffle-right": { direction: "down", reach: 1 },
  "driver-right": { direction: "up", reach: 1 },
  "housing-right": { direction: "down", reach: 1 },
  "cap-right": { direction: "up", reach: 1 },
  "yoke-right": { direction: "down", reach: 1.6 },
  headband: { direction: "down", reach: 1 },
};

const DEFAULT_LEADER: PartLeader = { direction: "up", reach: 1 };

export function partLeader(part: string): PartLeader {
  return PART_LEADERS[part] ?? DEFAULT_LEADER;
}

/** Where the page leaves the scroll for the canvas: written by the page, read every frame. */
export interface AnatomyChannel {
  /** The plate's passage, 0..1. */
  progress: number;
  /** Set by the live scene: asks for a frame after the page moved the progress. */
  invalidate: (() => void) | null;
}

export function createAnatomyChannel(): AnatomyChannel {
  return { progress: 0, invalidate: null };
}

/**
 * The drawing's page elements the live scene writes to every frame it draws: each part's dot (by
 * part name), the dots' layer (marked `data-shown` while they show), the centre line along the
 * cup's axis, and the instrument under the plate (readout and scale). Filled by the page's refs.
 */
export interface AnatomyOverlay {
  dots: Map<string, HTMLElement>;
  layer: HTMLElement | null;
  axis: SVGLineElement | null;
  readout: HTMLElement | null;
  /** Moves across the scale with the explode (its `left`, in percent of the scale). */
  thumb: HTMLElement | null;
  /** Fills the scale up to the thumb (scaleX). */
  fill: HTMLElement | null;
}

export function createAnatomyOverlay(): AnatomyOverlay {
  return { dots: new Map(), layer: null, axis: null, readout: null, thumb: null, fill: null };
}
