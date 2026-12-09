import type { FamilyParams } from "@/lib/three/model-descriptor";

import { plausibleDimensions } from "../dimensions";
import type { ModelDimensions } from "../types";
import { dacFront, integratedFront, tubeFront, type FrontControls } from "./front-layout";
import { tubeDeck, type TubeDeck } from "./tube-layout";

/**
 * Amplifier layout: every size and position of the chassis, the front panel and its controls,
 * from the family params and the catalog dimensions (width × height × depth, metres).
 *
 * Axes: +Y up, +X to the right, +Z towards the listener. The amplifier stands on its feet at
 * y = 0, centred on the origin; the front face of the panel is at `panel.faceZ` and the knobs
 * reach the front of the depth the catalog gives.
 */
export type AmplifierParams = FamilyParams["amplifier"];
export type AmplifierStyle = AmplifierParams["style"];

export const AMPLIFIER_DEFAULT_DIMENSIONS: Record<AmplifierStyle, ModelDimensions> = {
  integrated: [0.43, 0.145, 0.39],
  tube: [0.38, 0.2, 0.33],
  dac: [0.14, 0.045, 0.15],
};

/** Front plate of the integrated and valve amplifiers (machined from thick aluminium). */
export interface PanelLayout {
  width: number;
  height: number;
  thickness: number;
  centerY: number;
  /** z of the front face. */
  faceZ: number;
  /** Radius of the four edges that run front to back, and of the front face's round-over. */
  cornerRadius: number;
  edgeRadius: number;
}

/** The box behind the panel: steel cover (integrated), aluminium chassis (valve), the whole case (DAC). */
export interface ChassisLayout {
  width: number;
  height: number;
  depth: number;
  bottomY: number;
  centerZ: number;
  /** Radius of the vertical edges and round-overs of the top and bottom edges. */
  cornerRadius: number;
  topRadius: number;
  bottomRadius: number;
}

export interface FeetLayout {
  radius: number;
  /** Height of the turned foot body; the soft pad under it adds `padHeight`. */
  height: number;
  padHeight: number;
  positions: ReadonlyArray<readonly [x: number, z: number]>;
}

export interface AmplifierLayout {
  params: AmplifierParams;
  width: number;
  height: number;
  depth: number;
  feet: FeetLayout;
  chassis: ChassisLayout;
  /** Null for the DAC, whose case is one machined piece. */
  panel: PanelLayout | null;
  controls: FrontControls;
  /** Valves, transformers and cage of the valve amplifier. */
  deck: TubeDeck | null;
}

interface StyleSpec {
  footRadius: number;
  footHeight: number;
  padHeight: number;
  /** Inset of the feet from the sides and from the front and back of the chassis. */
  footInset: readonly [x: number, z: number];
  /** How far the knobs stand proud of the front face (they reach the catalog depth). */
  knobReach: number;
  panelThickness: number;
}

const STYLE_SPECS: Record<AmplifierStyle, StyleSpec> = {
  // Feet stand just behind the panel, so the low hero view shows them under its bottom edge.
  integrated: { footRadius: 0.021, footHeight: 0.0145, padHeight: 0.0025, footInset: [0.06, 0.03], knobReach: 0.027, panelThickness: 0.012 },
  tube: { footRadius: 0.017, footHeight: 0.012, padHeight: 0.002, footInset: [0.045, 0.026], knobReach: 0.023, panelThickness: 0.008 },
  dac: { footRadius: 0.0075, footHeight: 0.0025, padHeight: 0.0007, footInset: [0.018, 0.022], knobReach: 0.0015, panelThickness: 0 },
};

/** Share of the valve amplifier's height taken by the chassis (the cage stands above it). */
const TUBE_CHASSIS_SHARE = 0.36;
/** The integrated amplifier's steel cover sits inside the front panel's outline. */
const COVER_SIDE_INSET = 0.004;
const COVER_TOP_DROP = 0.006;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function feetLayout(spec: StyleSpec, width: number, backZ: number, frontZ: number): FeetLayout {
  const x = width / 2 - spec.footInset[0];
  const zFront = frontZ - spec.footInset[1];
  const zBack = backZ + spec.footInset[1];
  return {
    radius: spec.footRadius,
    height: spec.footHeight,
    padHeight: spec.padHeight,
    positions: [
      [-x, zFront],
      [x, zFront],
      [-x, zBack],
      [x, zBack],
    ],
  };
}

function panelLayout(spec: StyleSpec, width: number, height: number, bottomY: number, depth: number): PanelLayout {
  return {
    width,
    height,
    thickness: spec.panelThickness,
    centerY: bottomY + height / 2,
    faceZ: depth / 2 - spec.knobReach,
    cornerRadius: 0.004,
    edgeRadius: spec.panelThickness > 0.01 ? 0.0028 : 0.002,
  };
}

function frontedLayout(params: AmplifierParams, size: ModelDimensions): AmplifierLayout {
  const [width, height, depth] = size;
  const spec = STYLE_SPECS[params.style];
  const standY = spec.footHeight + spec.padHeight;
  const isTube = params.style === "tube";
  const panelHeight = isTube ? clamp(height * TUBE_CHASSIS_SHARE, 0.055, 0.095) : height - standY;
  const panel = panelLayout(spec, width, panelHeight, standY, depth);
  const backZ = -depth / 2;
  const panelBackZ = panel.faceZ - panel.thickness;
  const inset = isTube ? 0.0015 : COVER_SIDE_INSET;
  const chassis: ChassisLayout = {
    width: width - inset * 2,
    height: panelHeight - (isTube ? 0.0015 : COVER_TOP_DROP),
    depth: panelBackZ - backZ,
    bottomY: standY + (isTube ? 0 : 0.0015),
    centerZ: (panelBackZ + backZ) / 2,
    cornerRadius: isTube ? 0.006 : 0.004,
    topRadius: isTube ? 0.0045 : 0.003,
    bottomRadius: 0.0015,
  };
  const controls = isTube ? tubeFront(params, panel) : integratedFront(params, panel);
  const deck = isTube ? tubeDeck({ width, height, chassisTop: chassis.bottomY + chassis.height, frontZ: panelBackZ, backZ }) : null;
  return { params, width, height, depth, feet: feetLayout(spec, width, backZ, panelBackZ), chassis, panel, controls, deck };
}

function dacLayout(params: AmplifierParams, size: ModelDimensions): AmplifierLayout {
  const [width, height, depth] = size;
  const spec = STYLE_SPECS.dac;
  const standY = spec.footHeight + spec.padHeight;
  const frontZ = depth / 2 - spec.knobReach;
  const chassis: ChassisLayout = {
    width,
    height: height - standY,
    depth: depth - spec.knobReach,
    bottomY: standY,
    centerZ: -spec.knobReach / 2,
    cornerRadius: Math.min(width, depth) * 0.065,
    topRadius: 0.0045,
    bottomRadius: 0.0025,
  };
  const controls = dacFront(params, chassis, frontZ);
  return { params, width, height, depth, feet: feetLayout(spec, width, -depth / 2, frontZ), chassis, panel: null, controls, deck: null };
}

export function computeAmplifierLayout(params: AmplifierParams, dimensions?: ModelDimensions | null): AmplifierLayout {
  const size = plausibleDimensions(dimensions, AMPLIFIER_DEFAULT_DIMENSIONS[params.style]);
  return params.style === "dac" ? dacLayout(params, size) : frontedLayout(params, size);
}

/** Stable identity of a layout, for memoising geometry. */
export function amplifierLayoutKey(layout: AmplifierLayout): string {
  const { params, width, height, depth } = layout;
  return [params.style, params.knobs, params.meters, width, height, depth].map(String).join(":");
}
