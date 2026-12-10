/**
 * Layout rhythm presets. Density scales the vertical rhythm (section spacing) fully and the
 * margins and gutters by half as much, so a compact store is tighter without crowding the edges
 * of a phone and an airy one breathes without wasting a wide screen's columns. Touch targets never
 * change: they are fixed at 44 px by the components.
 */
import type { Appearance, FluidValue } from "./schema";

const DECIMALS = 1000;

function round(value: number): number {
  return Math.round(value * DECIMALS) / DECIMALS;
}

export function scaleFluid(value: FluidValue, factor: number): FluidValue {
  return { min: round(value.min * factor), max: round(value.max * factor) };
}

export function scaleSpace(space: Appearance["space"], factor: number): Appearance["space"] {
  const edgeFactor = 1 + (factor - 1) / 2;
  return {
    ...space,
    margin: scaleFluid(space.margin, edgeFactor),
    gutter: scaleFluid(space.gutter, edgeFactor),
    section: scaleFluid(space.section, factor),
    sectionSm: scaleFluid(space.sectionSm, factor),
  };
}

export const DENSITY_PRESETS = [
  { id: "compact", label: "Compact", factor: 0.8 },
  { id: "regular", label: "Regular", factor: 1 },
  { id: "airy", label: "Airy", factor: 1.25 },
] as const;
export type DensityId = (typeof DENSITY_PRESETS)[number]["id"];

export const CORNER_PRESETS = [
  { id: "square", label: "Square", radiusXs: 0, radiusSm: 0 },
  { id: "drafted", label: "Drafted", radiusXs: 2, radiusSm: 4 },
  { id: "soft", label: "Soft", radiusXs: 6, radiusSm: 12 },
  { id: "round", label: "Round", radiusXs: 12, radiusSm: 24 },
] as const;
export type CornerId = (typeof CORNER_PRESETS)[number]["id"];
