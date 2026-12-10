/**
 * The typefaces the appearance can choose from. Every family is declared once with next/font in
 * src/lib/fonts.ts (self-hosted, downloaded at build), which exposes it as the CSS variable named
 * here on <html>. Only Reddit Sans and Reddit Mono are preloaded; the others load when a theme
 * uses them, so an unused family costs a few lines of @font-face and no download.
 *
 * Pure data: the editor, the CSS generator and the schema read it without importing next/font.
 */

export const FONT_IDS = [
  "reddit-sans",
  "geist",
  "hanken-grotesk",
  "space-grotesk",
  "fraunces",
  "newsreader",
  "reddit-mono",
  "geist-mono",
  "jetbrains-mono",
  "ibm-plex-mono",
  "space-mono",
] as const;
export type FontId = (typeof FONT_IDS)[number];

export type FontKind = "sans" | "serif" | "mono";

export interface FontFamily {
  id: FontId;
  label: string;
  kind: FontKind;
  /** Set on <html> by next/font (src/lib/fonts.ts). */
  variable: `--font-${string}`;
  /** Lightest and heaviest weight of the files served: the type steps are clamped into it. */
  weights: readonly [number, number];
}

export const FONT_FAMILIES: Readonly<Record<FontId, FontFamily>> = {
  "reddit-sans": { id: "reddit-sans", label: "Reddit Sans", kind: "sans", variable: "--font-reddit-sans", weights: [200, 900] },
  geist: { id: "geist", label: "Geist", kind: "sans", variable: "--font-geist", weights: [100, 900] },
  "hanken-grotesk": {
    id: "hanken-grotesk",
    label: "Hanken Grotesk",
    kind: "sans",
    variable: "--font-hanken-grotesk",
    weights: [100, 900],
  },
  "space-grotesk": {
    id: "space-grotesk",
    label: "Space Grotesk",
    kind: "sans",
    variable: "--font-space-grotesk",
    weights: [300, 700],
  },
  fraunces: { id: "fraunces", label: "Fraunces", kind: "serif", variable: "--font-fraunces", weights: [100, 900] },
  newsreader: { id: "newsreader", label: "Newsreader", kind: "serif", variable: "--font-newsreader", weights: [200, 800] },
  "reddit-mono": { id: "reddit-mono", label: "Reddit Mono", kind: "mono", variable: "--font-reddit-mono", weights: [200, 900] },
  "geist-mono": { id: "geist-mono", label: "Geist Mono", kind: "mono", variable: "--font-geist-mono", weights: [100, 900] },
  "jetbrains-mono": {
    id: "jetbrains-mono",
    label: "JetBrains Mono",
    kind: "mono",
    variable: "--font-jetbrains-mono",
    weights: [100, 800],
  },
  "ibm-plex-mono": {
    id: "ibm-plex-mono",
    label: "IBM Plex Mono",
    kind: "mono",
    variable: "--font-ibm-plex-mono",
    weights: [300, 500],
  },
  "space-mono": { id: "space-mono", label: "Space Mono", kind: "mono", variable: "--font-space-mono", weights: [400, 700] },
};

const FALLBACKS: Record<FontKind, string> = {
  sans: "ui-sans-serif, system-ui, sans-serif",
  serif: "ui-serif, Georgia, serif",
  mono: 'ui-monospace, "SFMono-Regular", Menlo, monospace',
};

/** `var(--font-geist), ui-sans-serif, system-ui, sans-serif`: the family with the system's own after it. */
export function fontStack(id: FontId): string {
  const family = FONT_FAMILIES[id];
  return `var(${family.variable}), ${FALLBACKS[family.kind]}`;
}

/** Families for headings and running text (sans and serif), and for labels and figures (mono). */
export const TEXT_FONT_IDS: readonly FontId[] = FONT_IDS.filter((id) => FONT_FAMILIES[id].kind !== "mono");
export const MONO_FONT_IDS: readonly FontId[] = FONT_IDS.filter((id) => FONT_FAMILIES[id].kind === "mono");

/** A weight the family can draw: a variable font takes any value in its range, the rest snap to it. */
export function clampWeight(id: FontId, weight: number): number {
  const [lightest, heaviest] = FONT_FAMILIES[id].weights;
  return Math.min(Math.max(weight, lightest), heaviest);
}
