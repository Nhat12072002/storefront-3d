"use client";

import { PlaceholderVolume, type PlaceholderBlock } from "./shared/placeholder-volume";
import type { FamilyModelProps } from "./types";

/**
 * PLACEHOLDER — headphone stands (arc, post, hook) as a base and an upright at real size. To be
 * replaced by the modelled family (same props, same export name).
 */
export function HeadphoneStandModel({ params, colorway }: FamilyModelProps<"headphone-stand">) {
  if (params.style === "hook") {
    return (
      <PlaceholderVolume
        colorway={colorway}
        blocks={[
          { size: [0.03, 0.06, 0.02], position: [0, 0.03, 0], slot: "body", radius: 0.004 },
          { size: [0.03, 0.012, 0.07], position: [0, 0.006, 0.035], slot: "accent", radius: 0.005 },
        ]}
      />
    );
  }
  const blocks: PlaceholderBlock[] = [
    { size: [0.12, 0.012, 0.12], position: [0, 0.006, 0], slot: "body", radius: 0.005 },
    { size: [0.018, 0.25, 0.018], position: [0, 0.137, 0], slot: params.style === "arc" ? "body" : "accent", radius: 0.008 },
    { size: [0.1, 0.02, 0.03], position: [0, 0.262, 0], slot: "soft", radius: 0.009 },
  ];
  return <PlaceholderVolume colorway={colorway} blocks={blocks} />;
}
