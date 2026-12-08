"use client";

import { PlaceholderVolume, type PlaceholderBlock } from "./shared/placeholder-volume";
import type { FamilyModelProps } from "./types";

/**
 * PLACEHOLDER — integrated amplifier, valve amplifier and desktop DAC as a chassis with knobs at
 * real size. To be replaced by the modelled family (same props, same export name).
 */
const CHASSIS = {
  integrated: [0.43, 0.12, 0.35],
  tube: [0.3, 0.1, 0.25],
  dac: [0.12, 0.045, 0.15],
} as const;

export function AmplifierModel({ params, colorway }: FamilyModelProps<"amplifier">) {
  const [width, height, depth] = CHASSIS[params.style];
  const knobSize = Math.min(height * 0.5, 0.045);
  const blocks: PlaceholderBlock[] = [{ size: [width, height, depth], position: [0, height / 2, 0], slot: "body", radius: 0.006 }];
  for (let index = 0; index < params.knobs; index += 1) {
    const x = (index - (params.knobs - 1) / 2) * width * 0.3;
    blocks.push({ size: [knobSize, knobSize, 0.02], position: [x, height / 2, depth / 2 + 0.01], slot: "accent", radius: knobSize * 0.45 });
  }
  if (params.style === "tube") blocks.push({ size: [0.04, 0.1, 0.04], position: [0, height + 0.05, -0.04], slot: "accent", radius: 0.019 });
  return <PlaceholderVolume colorway={colorway} blocks={blocks} />;
}
