import type { FamilyParams } from "@/lib/three/model-descriptor";

import type { ModelDimensions } from "../types";

/**
 * Construction of the two plinths and the two drives, in metres. Proportions follow measured
 * decks of the same class: a 40–50 mm solid slab on turned feet with an outer-rim belt drive, and
 * a cast plinth on sprung feet with a direct-drive platter in the proportions of the classic
 * Japanese decks. Both carry 9 in tonearms (229–230 mm effective length, 22° offset).
 */
export type TurntableParams = FamilyParams["turntable"];
export type PlinthStyle = TurntableParams["plinth"];
export type DriveStyle = TurntableParams["drive"];

/** Catalog size per plinth when a product gives none: width × depth × height. */
export const TURNTABLE_DEFAULT_DIMENSIONS: Record<PlinthStyle, ModelDimensions> = {
  slab: [0.44, 0.36, 0.125],
  rounded: [0.453, 0.353, 0.142],
};

export interface PlinthSpec {
  footHeight: number;
  footRadius: number;
  /** Inset of the foot centres from the plinth's side and front/back edges. */
  footInset: readonly [number, number];
  /** Corner radius seen from above, and the round-overs of the top and bottom edges. */
  cornerRadius: number;
  topRound: number;
  bottomRound: number;
  /** The plinth takes whatever height the catalog leaves it, within these limits. */
  minThickness: number;
  maxThickness: number;
}

export const PLINTH_SPECS: Record<PlinthStyle, PlinthSpec> = {
  slab: {
    footHeight: 0.016,
    footRadius: 0.019,
    footInset: [0.05, 0.045],
    cornerRadius: 0.008,
    topRound: 0.005,
    bottomRound: 0.003,
    minThickness: 0.034,
    maxThickness: 0.06,
  },
  rounded: {
    footHeight: 0.018,
    footRadius: 0.029,
    footInset: [0.056, 0.052],
    cornerRadius: 0.032,
    topRound: 0.011,
    bottomRound: 0.006,
    minThickness: 0.042,
    maxThickness: 0.07,
  },
};

export interface DriveSpec {
  platterRadius: number;
  platterThickness: number;
  /** Gap between the plinth top and the platter; the bearing shows in it. */
  platterGap: number;
  /** Space between the platter and the left edge of the plinth. */
  platterMargin: number;
  matThickness: number;
  /** Tonearm pivot relative to the spindle (x to the right, z to the front). */
  pivot: readonly [number, number];
  effectiveLength: number;
  /** Angle between the cartridge and the pivot-to-stylus line, radians. */
  offsetAngle: number;
  /** Height of the arm tube's axis above the record. */
  armHeight: number;
  /** Distance of the parked stylus from the spindle (just beyond the record's edge). */
  restRadius: number;
  counterweightRadius: number;
}

const DEG = Math.PI / 180;

export const DRIVE_SPECS: Record<DriveStyle, DriveSpec> = {
  belt: {
    platterRadius: 0.15,
    platterThickness: 0.024,
    platterGap: 0.005,
    platterMargin: 0.025,
    matThickness: 0.003,
    pivot: [0.18, -0.112],
    effectiveLength: 0.229,
    offsetAngle: 22 * DEG,
    armHeight: 0.024,
    restRadius: 0.168,
    counterweightRadius: 0.0165,
  },
  direct: {
    // 310 mm: the platter clears the inside of the lid's front and back walls.
    platterRadius: 0.155,
    platterThickness: 0.019,
    platterGap: 0.0015,
    platterMargin: 0.022,
    matThickness: 0.003,
    pivot: [0.195, -0.09],
    effectiveLength: 0.23,
    offsetAngle: 22 * DEG,
    armHeight: 0.022,
    restRadius: 0.172,
    counterweightRadius: 0.015,
  },
};

/**
 * Smoked acrylic lid: outer height above the plinth top, wall, edge radius, and how far its foot
 * stands in from the plinth's top edge round-over (it rests on the flat of the top).
 */
export const LID_SPEC = { height: 0.07, wall: 0.004, edgeRadius: 0.008, inset: 0.0005, clearance: 0.003 } as const;

/** 12 in LP: radius, thickness at the edge bead, label radius, spindle hole radius. */
export const RECORD_SPEC = { radius: 0.1508, thickness: 0.0019, labelRadius: 0.0505, holeRadius: 0.00365 } as const;

/** Height of the tonearm bearing housing above the arm tube's axis. */
export const BEARING_CAP = 0.007;
