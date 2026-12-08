"use client";

import { PlaceholderVolume, type PlaceholderBlock } from "./shared/placeholder-volume";
import type { FamilyModelProps } from "./types";

/**
 * PLACEHOLDER — bookshelf, monitor and tower loudspeakers as rounded cabinets with a front baffle
 * at real size. To be replaced by the modelled family (same props, same export name).
 */
const CABINETS = {
  bookshelf: [0.18, 0.3, 0.24],
  monitor: [0.17, 0.27, 0.22],
  tower: [0.22, 1, 0.3],
} as const;
const PAIR_GAP = 0.12;

export function BookshelfSpeakerModel({ params, colorway }: FamilyModelProps<"bookshelf-speaker">) {
  const [width, height, depth] = CABINETS[params.format];
  const offsets = params.pair ? [-(width + PAIR_GAP) / 2, (width + PAIR_GAP) / 2] : [0];
  const blocks: PlaceholderBlock[] = offsets.flatMap((x) => [
    { size: [width, height, depth], position: [x, height / 2, 0], slot: "body" },
    { size: [width * 0.86, height * 0.9, 0.006], position: [x, height / 2, depth / 2], slot: params.grille ? "soft" : "accent" },
  ]);
  return <PlaceholderVolume colorway={colorway} blocks={blocks} />;
}
