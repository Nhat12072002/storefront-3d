/**
 * Top deck of the valve amplifier: a row of small signal valves behind the front panel, the four
 * EL34 output valves behind them, the transformer covers along the back and the wire cage over
 * the valves. Sizes follow the real parts: an EL34 is 32 mm across and stands about 105 mm above
 * its socket, a noval (12AX7 / 12AU7) is 22 mm across and about 50 mm tall.
 */
export type ValveKind = "el34" | "noval";

export interface ValvePlacement {
  kind: ValveKind;
  x: number;
  z: number;
}

export interface TransformerPlacement {
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

export interface CageLayout {
  halfWidth: number;
  frontZ: number;
  backZ: number;
  bottomY: number;
  topY: number;
}

export interface TubeDeck {
  /** Top surface of the chassis. */
  deckY: number;
  valves: ValvePlacement[];
  transformers: TransformerPlacement[];
  cage: CageLayout;
  focus: { center: readonly [number, number, number]; size: number };
}

interface DeckInput {
  width: number;
  height: number;
  chassisTop: number;
  /** Back of the front panel and back of the chassis. */
  frontZ: number;
  backZ: number;
}

export const VALVE_RADIUS: Record<ValveKind, number> = { el34: 0.0163, noval: 0.0108 };
/** Seated height of each valve above the deck, to the tip of the glass (see valve-geometry). */
const VALVE_TOP: Record<ValveKind, number> = { el34: 0.109, noval: 0.051 };
const POWER_PITCH = 0.06;
/** Output valves never stand closer than their sockets allow. */
const MIN_POWER_PITCH = 0.04;
/** Signal valves stand at two thirds of the output valves' pitch (a 12AX7 is narrower). */
const SIGNAL_SHARE = 2 / 3;
const ROW_STEPS = [-1.5, -0.5, 0.5, 1.5] as const;
/** Clearance between the cage wires and the glass, at the sides and above the tallest valve. */
const CAGE_CLEARANCE = 0.02;
const CAGE_HEADROOM = 0.006;
const BACK_MARGIN = 0.012;
const TRANSFORMER_GAP = 0.014;
const MAINS = { width: 0.11, height: 0.1, depth: 0.095 } as const;
const OUTPUT = { width: 0.085, height: 0.09, depth: 0.085 } as const;
const MIN_TRANSFORMER_DEPTH = 0.045;
/** Signal valves stand this far behind the panel, the output valves this far behind them. */
const SIGNAL_SETBACK = 0.05;
const ROW_PITCH = 0.06;

export function tubeDeck({ width, height, chassisTop, frontZ, backZ }: DeckInput): TubeDeck {
  const pitch = Math.max(Math.min(POWER_PITCH, (width - 0.14) / 4), MIN_POWER_PITCH);
  const signalZ = frontZ - SIGNAL_SETBACK;
  const powerZ = signalZ - ROW_PITCH;
  const valves: ValvePlacement[] = [
    ...ROW_STEPS.map((step) => ({ kind: "noval" as const, x: step * pitch * SIGNAL_SHARE, z: signalZ })),
    ...ROW_STEPS.map((step) => ({ kind: "el34" as const, x: step * pitch, z: powerZ })),
  ];
  // The cage stands as tall as the catalog height, and never lower than the valves need.
  const cage: CageLayout = {
    halfWidth: 1.5 * pitch + VALVE_RADIUS.el34 + CAGE_CLEARANCE,
    frontZ: signalZ + VALVE_RADIUS.noval + CAGE_CLEARANCE * 0.85,
    backZ: powerZ - VALVE_RADIUS.el34 - CAGE_CLEARANCE,
    bottomY: chassisTop,
    topY: Math.max(height, chassisTop + VALVE_TOP.el34 + CAGE_HEADROOM),
  };
  // Output transformers either side of the larger mains transformer, in the room behind the cage.
  const rowBack = backZ + BACK_MARGIN;
  const depthScale = Math.max(Math.min(1, (cage.backZ - TRANSFORMER_GAP - rowBack) / MAINS.depth), MIN_TRANSFORMER_DEPTH / MAINS.depth);
  const heightLimit = cage.topY - chassisTop;
  const mains = { width: Math.min(MAINS.width, width * 0.29), height: Math.min(MAINS.height, heightLimit), depth: MAINS.depth * depthScale };
  const output = { width: Math.min(OUTPUT.width, width * 0.22), height: Math.min(OUTPUT.height, heightLimit * 0.9), depth: OUTPUT.depth * depthScale };
  const outputX = mains.width / 2 + TRANSFORMER_GAP + output.width / 2;
  const rowZ = rowBack + mains.depth / 2;
  const transformers: TransformerPlacement[] = [
    { x: -outputX, z: rowZ, ...output },
    { x: 0, z: rowZ, ...mains },
    { x: outputX, z: rowZ, ...output },
  ];
  return {
    deckY: chassisTop,
    valves,
    transformers,
    cage,
    focus: { center: [pitch, chassisTop + 0.058, (signalZ + powerZ) / 2], size: 0.13 },
  };
}
