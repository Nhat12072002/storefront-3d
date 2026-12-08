"use client";

import { useMediaQuery } from "@/hooks/use-media-query";

/**
 * Render budget of a live stage. Phones and touch tablets get a lower pixel ratio and smaller
 * shadow maps: their screens are dense enough that 1.5 device pixels per CSS pixel already reads
 * sharp, and fill rate is what drains a phone battery.
 */
export interface StageQuality {
  /** Device-pixel-ratio range handed to the canvas (clamped to the screen's own ratio). */
  dpr: [number, number];
  /** Resolution of the soft ground shadow maps. */
  shadowResolution: number;
  /** Resolution of the key light's self-shadow map. */
  keyShadowMapSize: number;
  isCompact: boolean;
}

const COMPACT_QUERY = "(max-width: 767px), (pointer: coarse)";

const FULL: StageQuality = { dpr: [1, 1.75], shadowResolution: 1024, keyShadowMapSize: 1024, isCompact: false };
const COMPACT: StageQuality = { dpr: [1, 1.5], shadowResolution: 512, keyShadowMapSize: 512, isCompact: true };

export function useStageQuality(): StageQuality {
  return useMediaQuery(COMPACT_QUERY) ? COMPACT : FULL;
}
