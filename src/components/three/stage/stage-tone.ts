"use client";

import { useState } from "react";

/**
 * How the live stages sit on the store's ground. The appearance sets two tokens on the document
 * root (src/domain/appearance/css.ts): `--stage-shadow` scales the contact shadow (a dark ground
 * swallows it, a white one wants it firmer) and `--stage-exposure` the light rig (dark products
 * need more light to separate from a dark page). The shipped values are 1 and 1.
 *
 * Read once when a stage mounts: the canvas is client-only, and the appearance does not change
 * under a page that is open (saving it reloads the store's shell).
 */
export interface StageTone {
  shadow: number;
  exposure: number;
}

export const NEUTRAL_STAGE_TONE: StageTone = { shadow: 1, exposure: 1 };

const SHADOW_RANGE = [0, 1.5] as const;
const EXPOSURE_RANGE = [0.6, 1.6] as const;

function readNumber(style: CSSStyleDeclaration, name: string, fallback: number, [min, max]: readonly [number, number]): number {
  const value = Number.parseFloat(style.getPropertyValue(name));
  return Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;
}

export function readStageTone(element: Element): StageTone {
  const style = getComputedStyle(element);
  return {
    shadow: readNumber(style, "--stage-shadow", NEUTRAL_STAGE_TONE.shadow, SHADOW_RANGE),
    exposure: readNumber(style, "--stage-exposure", NEUTRAL_STAGE_TONE.exposure, EXPOSURE_RANGE),
  };
}

/** The store's stage tone; neutral when `isThemed` is false (stills and calibration keep the reference light). */
export function useStageTone(isThemed: boolean): StageTone {
  const [tone] = useState(() =>
    isThemed && typeof document !== "undefined" ? readStageTone(document.documentElement) : NEUTRAL_STAGE_TONE,
  );
  return tone;
}
