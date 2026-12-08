"use client";

import { PlaceholderVolume, type PlaceholderBlock } from "./shared/placeholder-volume";
import type { FamilyModelProps } from "./types";

/**
 * PLACEHOLDER — portable speakers (cylinder, pill, lantern, brick) as rounded volumes at real
 * size. To be replaced by the modelled family (same props, same export name).
 */
const SHAPES = {
  cylinder: [0.075, 0.18, 0.075],
  pill: [0.2, 0.07, 0.07],
  lantern: [0.12, 0.22, 0.12],
  brick: [0.25, 0.15, 0.1],
} as const;

export function PortableSpeakerModel({ params, colorway }: FamilyModelProps<"portable-speaker">) {
  const [width, height, depth] = SHAPES[params.shape];
  const round = params.shape === "brick" ? 0.012 : Math.min(width, depth) * 0.45;
  const blocks: PlaceholderBlock[] = [
    { size: [width, height, depth], position: [0, height / 2, 0], slot: "soft", radius: round },
    { size: [width * 0.7, 0.012, depth * 0.7], position: [0, height, 0], slot: "body", radius: 0.005 },
  ];
  if (params.strap) blocks.push({ size: [0.012, 0.05, 0.004], position: [width / 2, height * 0.8, 0], slot: "accent", radius: 0.0018 });
  return <PlaceholderVolume colorway={colorway} blocks={blocks} />;
}
