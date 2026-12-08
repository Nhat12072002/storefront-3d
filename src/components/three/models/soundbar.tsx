"use client";

import { PlaceholderVolume } from "./shared/placeholder-volume";
import type { FamilyModelProps } from "./types";

/**
 * PLACEHOLDER — soundbar as a long rounded bar with a fabric front, at real size. To be replaced
 * by the modelled family (same props, same export name).
 */
const LENGTH = { compact: 0.8, full: 1.2 } as const;
const HEIGHT = 0.065;
const DEPTH = 0.1;

export function SoundbarModel({ params, colorway }: FamilyModelProps<"soundbar">) {
  const length = LENGTH[params.length];
  return (
    <PlaceholderVolume
      colorway={colorway}
      blocks={[
        { size: [length, HEIGHT, DEPTH], position: [0, HEIGHT / 2, 0], slot: "body", radius: 0.02 },
        { size: [length * 0.98, HEIGHT * 0.86, 0.004], position: [0, HEIGHT / 2, DEPTH / 2], slot: params.fabric ? "soft" : "accent", radius: 0.0018 },
      ]}
    />
  );
}
