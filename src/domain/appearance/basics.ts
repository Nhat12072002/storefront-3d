/**
 * The Basics panel: six choices, each rewriting the tokens it owns and leaving the rest alone.
 * Mode, ground and accent rebuild the palette (palette.ts) so it stays legible; fonts, corners and
 * density set their groups from presets. The current choice is read back from the tokens, so a
 * hand-edited value simply shows as no preset selected.
 */
import type { Hex } from "./color";
import { CORNER_PRESETS, DENSITY_PRESETS, scaleSpace, type CornerId, type DensityId } from "./density";
import type { FontId } from "./fonts";
import { buildPalette, withAccent } from "./palette";
import type { Appearance, Mode } from "./schema";
import { DEFAULT_APPEARANCE, getTemplate } from "./templates";

export interface ToneOption {
  id: string;
  label: string;
  hex: Hex;
}

export const GROUND_TONES: Record<Mode, readonly ToneOption[]> = {
  light: [
    { id: "stone", label: "Stone", hex: "#dfdedb" },
    { id: "paper", label: "Paper", hex: "#f5f4f0" },
    { id: "sand", label: "Sand", hex: "#e9dfcb" },
    { id: "slate", label: "Slate", hex: "#d7dce1" },
  ],
  dark: [
    { id: "graphite", label: "Graphite", hex: "#1a1917" },
    { id: "night", label: "Night", hex: "#11151d" },
    { id: "umber", label: "Umber", hex: "#201a15" },
    { id: "prussian", label: "Prussian", hex: "#13295c" },
  ],
};

/** Accent swatches. No violet: the design rules keep it out of the store. */
export const ACCENT_SWATCHES: readonly ToneOption[] = [
  { id: "blueprint", label: "Blueprint", hex: "#2456d6" },
  { id: "vermilion", label: "Vermilion", hex: "#cf3f1a" },
  { id: "amber", label: "Amber", hex: "#c4561c" },
  { id: "moss", label: "Moss", hex: "#3d6b3a" },
  { id: "teal", label: "Teal", hex: "#0e6c70" },
  { id: "sun", label: "Sun", hex: "#f2c14e" },
];

export interface FontPairing {
  id: string;
  label: string;
  display: FontId;
  text: FontId;
  mono: FontId;
}

export const FONT_PAIRINGS: readonly FontPairing[] = [
  { id: "reddit", label: "Reddit Sans and Mono", display: "reddit-sans", text: "reddit-sans", mono: "reddit-mono" },
  { id: "geist", label: "Geist and Geist Mono", display: "geist", text: "geist", mono: "geist-mono" },
  { id: "newsreader", label: "Newsreader with Hanken Grotesk", display: "newsreader", text: "hanken-grotesk", mono: "jetbrains-mono" },
  { id: "fraunces", label: "Fraunces with Hanken Grotesk", display: "fraunces", text: "hanken-grotesk", mono: "ibm-plex-mono" },
  { id: "space", label: "Space Grotesk and Space Mono", display: "space-grotesk", text: "space-grotesk", mono: "space-mono" },
  { id: "drafting", label: "Reddit Sans with JetBrains Mono", display: "reddit-sans", text: "reddit-sans", mono: "jetbrains-mono" },
];

/** Stage settings that suit a light or a dark ground when the mode flips. */
const STAGE_FOR_MODE: Record<Mode, Appearance["stage"]> = {
  light: { shadow: 1, exposure: 1 },
  dark: { shadow: 0.6, exposure: 1.18 },
};

export function applyMode(appearance: Appearance, mode: Mode): Appearance {
  if (appearance.mode === mode) return appearance;
  const ground = GROUND_TONES[mode][0].hex;
  const colors = buildPalette({ mode, ground, accent: appearance.colors.blueprint });
  return { ...appearance, mode, colors, stage: STAGE_FOR_MODE[mode] };
}

export function applyGround(appearance: Appearance, ground: Hex): Appearance {
  const colors = buildPalette({ mode: appearance.mode, ground, accent: appearance.colors.blueprint });
  return { ...appearance, colors };
}

export function applyAccent(appearance: Appearance, accent: Hex): Appearance {
  return { ...appearance, colors: withAccent(appearance.colors, accent, appearance.mode) };
}

export function applyFontPairing(appearance: Appearance, pairing: FontPairing): Appearance {
  return { ...appearance, type: { ...appearance.type, display: pairing.display, text: pairing.text, mono: pairing.mono } };
}

export function applyCorners(appearance: Appearance, id: CornerId): Appearance {
  const preset = CORNER_PRESETS.find((corner) => corner.id === id) ?? CORNER_PRESETS[1];
  return { ...appearance, shape: { ...appearance.shape, radiusXs: preset.radiusXs, radiusSm: preset.radiusSm } };
}

/** Density scales the template's own rhythm (or the default one for a custom theme). */
export function applyDensity(appearance: Appearance, id: DensityId): Appearance {
  const preset = DENSITY_PRESETS.find((density) => density.id === id) ?? DENSITY_PRESETS[1];
  return { ...appearance, space: { ...scaleSpace(DEFAULT_APPEARANCE.space, preset.factor), header: appearance.space.header, page: appearance.space.page } };
}

export function currentPairing(appearance: Appearance): FontPairing | null {
  const { display, text, mono } = appearance.type;
  return FONT_PAIRINGS.find((pairing) => pairing.display === display && pairing.text === text && pairing.mono === mono) ?? null;
}

export function currentCorners(appearance: Appearance): CornerId | null {
  const { radiusXs, radiusSm } = appearance.shape;
  return CORNER_PRESETS.find((corner) => corner.radiusXs === radiusXs && corner.radiusSm === radiusSm)?.id ?? null;
}

function sameSpace(a: Appearance["space"], b: Appearance["space"]): boolean {
  return (["margin", "gutter", "section", "sectionSm"] as const).every((key) => a[key].min === b[key].min && a[key].max === b[key].max);
}

export function currentDensity(appearance: Appearance): DensityId | null {
  return DENSITY_PRESETS.find((density) => sameSpace(scaleSpace(DEFAULT_APPEARANCE.space, density.factor), appearance.space))?.id ?? null;
}

/** The template a theme is based on, back as it ships ("Reset to Dark studio"). */
export function templateBase(appearance: Appearance): Appearance {
  return appearance.template === "custom" ? DEFAULT_APPEARANCE : getTemplate(appearance.template).appearance;
}
