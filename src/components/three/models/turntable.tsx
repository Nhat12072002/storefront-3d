"use client";

import { PlaceholderVolume, type PlaceholderBlock } from "./shared/placeholder-volume";
import type { FamilyModelProps } from "./types";

/**
 * PLACEHOLDER — turntable as a plinth, platter and tonearm block at real size. To be replaced by
 * the modelled family (same props, same export name).
 */
const PLINTH = [0.44, 0.07, 0.35] as const;

export function TurntableModel({ params, colorway }: FamilyModelProps<"turntable">) {
  const [width, height, depth] = PLINTH;
  const blocks: PlaceholderBlock[] = [
    { size: [width, height, depth], position: [0, height / 2, 0], slot: "body", radius: params.plinth === "rounded" ? 0.03 : 0.006 },
    { size: [0.3, 0.02, 0.3], position: [-0.04, height + 0.01, 0], slot: params.record ? "soft" : "accent", radius: 0.009 },
    { size: [0.02, 0.03, 0.2], position: [0.16, height + 0.015, -0.02], slot: "accent", radius: 0.006 },
  ];
  if (params.dustCover) blocks.push({ size: [width, 0.004, depth], position: [0, height + 0.1, 0], slot: "accent", radius: 0.0018 });
  return <PlaceholderVolume colorway={colorway} blocks={blocks} />;
}
