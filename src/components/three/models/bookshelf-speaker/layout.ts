import type { FamilyParams } from "@/lib/three/model-descriptor";

import { plausibleDimensions } from "../dimensions";
import type { ModelDimensions } from "../types";
import { FORMAT_SPECS, type DriverKind, type FormatSpec } from "./format-specs";
import type { RectOutline } from "./rect-outline";

/**
 * Loudspeaker layout: every size and position of a cabinet and its drivers, from the family
 * params and the catalog dimensions (height × width × depth per speaker, metres).
 *
 * Axes: +Y up, +X to the right, +Z towards the listener. Each cabinet is modelled around its own
 * centre (x = 0, y = 0, z = 0 in the middle of the box) and stood on its feet or plinth by the
 * speaker group. The baffle face is at z = depth / 2.
 */
export type BookshelfParams = FamilyParams["bookshelf-speaker"];
export type CabinetFormat = BookshelfParams["format"];
export type SpeakerSide = "left" | "right";

export const BOOKSHELF_DEFAULT_DIMENSIONS: Record<CabinetFormat, ModelDimensions> = {
  bookshelf: [0.28, 0.175, 0.23],
  monitor: [0.275, 0.18, 0.23],
  tower: [1.02, 0.21, 0.32],
};

export interface DriverPlacement {
  kind: DriverKind;
  /** Outer radius of the frame or waveguide, metres. */
  radius: number;
  /** Centre height relative to the cabinet centre. */
  y: number;
}

export interface SpeakerPlacement {
  side: SpeakerSide;
  x: number;
  /** Toe-in about +Y, radians. */
  rotationY: number;
  /** Holds the amplifier and inputs (active speakers). */
  isActive: boolean;
}

export interface BookshelfLayout {
  params: BookshelfParams;
  spec: FormatSpec;
  width: number;
  depth: number;
  /** Height of the box itself (without feet or plinth). */
  cabinetHeight: number;
  /** Height of the cabinet centre above the ground. */
  centerY: number;
  /** Cross-section of the box (x, y around the cabinet centre). */
  outline: RectOutline;
  /** Front of the side wrap = back of the baffle. */
  baffleBack: number;
  drivers: DriverPlacement[];
  /** Front slot port (monitor) or rear round port centre height. */
  portY: number;
  speakers: SpeakerPlacement[];
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/** Largest driver frame radius that fits the baffle face with the format's side margin. */
function fitRadius(spec: FormatSpec, width: number, nominal: number): number {
  return Math.min(nominal, width / 2 - spec.chamferInset - spec.sideMargin);
}

/** Drivers from the top of the baffle down: tweeter, then midrange, then woofer. */
function placeDrivers(spec: FormatSpec, width: number, cabinetHeight: number, drivers: 2 | 3): DriverPlacement[] {
  const kinds: DriverKind[] = drivers === 3 ? ["tweeter", "midrange", "woofer"] : ["tweeter", "woofer"];
  const placements: DriverPlacement[] = [];
  let cursor = cabinetHeight / 2 - spec.chamferInset - spec.topMargin;
  kinds.forEach((kind, index) => {
    const radius = kind === "tweeter" ? spec.waveguideRadius : fitRadius(spec, width, spec.driverRadius[kind]);
    if (index > 0) cursor -= spec.driverGaps[index - 1];
    placements.push({ kind, radius, y: cursor - radius });
    cursor -= radius * 2;
  });
  return placements;
}

function placeSpeakers(params: BookshelfParams, spec: FormatSpec, width: number): SpeakerPlacement[] {
  const isActive = (side: SpeakerSide) => spec.activeSides.includes(side);
  if (!params.pair) return [{ side: "left", x: 0, rotationY: 0, isActive: isActive("left") }];
  const offset = (width + width * spec.pairGap) / 2;
  return [
    { side: "left", x: -offset, rotationY: spec.toeIn, isActive: isActive("left") },
    { side: "right", x: offset, rotationY: -spec.toeIn, isActive: isActive("right") },
  ];
}

export function computeBookshelfLayout(params: BookshelfParams, dimensions?: ModelDimensions | null): BookshelfLayout {
  const spec = FORMAT_SPECS[params.format];
  const [height, width, depth] = plausibleDimensions(dimensions, BOOKSHELF_DEFAULT_DIMENSIONS[params.format]);
  const cabinetHeight = height - spec.standHeight;
  const drivers = placeDrivers(spec, width, cabinetHeight, params.drivers);
  const lowest = drivers[drivers.length - 1];
  const portY =
    spec.port === "front-slot"
      ? clamp(lowest.y - lowest.radius - spec.portSlot.gap - spec.portSlot.halfHeight, -cabinetHeight / 2 + spec.chamferInset + 0.01, 0)
      : cabinetHeight * spec.rearPortShare;
  return {
    params,
    spec,
    width,
    depth,
    cabinetHeight,
    centerY: spec.standHeight + cabinetHeight / 2,
    outline: { halfWidth: width / 2, halfHeight: cabinetHeight / 2, radius: spec.edgeRadius },
    baffleBack: depth / 2 - spec.baffleThickness,
    drivers,
    portY,
    speakers: placeSpeakers(params, spec, width),
  };
}

/** Stable identity of a layout, for memoising geometry. */
export function bookshelfLayoutKey(layout: BookshelfLayout): string {
  const { params, width, depth, cabinetHeight } = layout;
  return [params.format, params.drivers, params.grille, params.pair, width, depth, cabinetHeight].map(String).join(":");
}
