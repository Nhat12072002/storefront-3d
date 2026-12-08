"use client";

import { PlaceholderVolume } from "./shared/placeholder-volume";
import type { FamilyModelProps } from "./types";

/**
 * PLACEHOLDER — hard case for over-ear headphones as a rounded shell with a zip line at real
 * size. To be replaced by the modelled family (same props, same export name).
 */
const SHELL = { oval: [0.22, 0.08, 0.19], box: [0.24, 0.09, 0.2] } as const;

export function CarryCaseModel({ params, colorway }: FamilyModelProps<"carry-case">) {
  const [width, height, depth] = SHELL[params.shape];
  return (
    <PlaceholderVolume
      colorway={colorway}
      blocks={[
        { size: [width, height, depth], position: [0, height / 2, 0], slot: "body", radius: params.shape === "oval" ? 0.035 : 0.015 },
        { size: [width * 1.005, 0.006, depth * 1.005], position: [0, height / 2, 0], slot: "accent", radius: 0.0028 },
      ]}
    />
  );
}
