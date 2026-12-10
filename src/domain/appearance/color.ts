/**
 * Colour maths for the appearance settings: hex parsing, WCAG 2.2 relative luminance and contrast,
 * and OKLCH lightness steps for deriving a palette that keeps its hue while it meets a contrast
 * target. Pure functions, no DOM: the admin editor, the server and the tests share them.
 *
 * WCAG contrast (https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio) is computed on sRGB with the
 * 0.04045 threshold of the sRGB standard; OKLab follows Björn Ottosson's published matrices.
 */

/** "#rrggbb", lowercase. The only colour format the appearance stores. */
export type Hex = `#${string}`;

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

/** AA for normal text (1.4.3). */
export const AA_TEXT = 4.5;
/** AA for large text, user interface components and graphical objects (1.4.3, 1.4.11). */
export const AA_NON_TEXT = 3;

const HEX_PATTERN = /^#[0-9a-f]{6}$/;
const SHORT_HEX_PATTERN = /^#[0-9a-f]{3}$/;
const CHANNEL_MAX = 255;

export function isHex(value: string): value is Hex {
  return HEX_PATTERN.test(value);
}

/** "#ABC", "abc", "#AABBCC" → "#aabbcc"; anything else → null. */
export function normalizeHex(input: string): Hex | null {
  const value = input.trim().toLowerCase();
  const withHash = value.startsWith("#") ? value : `#${value}`;
  if (HEX_PATTERN.test(withHash)) return withHash as Hex;
  if (SHORT_HEX_PATTERN.test(withHash)) {
    const [r, g, b] = withHash.slice(1);
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return null;
}

export function hexToRgb(hex: Hex): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & CHANNEL_MAX, g: (value >> 8) & CHANNEL_MAX, b: value & CHANNEL_MAX };
}

function channelHex(channel: number): string {
  return Math.round(Math.min(Math.max(channel, 0), CHANNEL_MAX)).toString(16).padStart(2, "0");
}

export function rgbToHex({ r, g, b }: Rgb): Hex {
  return `#${channelHex(r)}${channelHex(g)}${channelHex(b)}`;
}

/** sRGB channel (0–255) → linear light (0–1). */
function toLinear(channel: number): number {
  const value = channel / CHANNEL_MAX;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** Linear light (0–1) → sRGB channel (0–255), unclamped. */
function fromLinear(value: number): number {
  const encoded = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
  return encoded * CHANNEL_MAX;
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(hex: Hex): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** WCAG contrast ratio of two opaque colours, 1 to 21, order-independent. */
export function contrastRatio(a: Hex, b: Hex): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

/** A ratio as people read it: 4.48 is shown as "4.48", never rounded up to a pass. */
export function formatRatio(ratio: number): string {
  return (Math.floor(ratio * 100) / 100).toFixed(2);
}

/** `color` drawn at `alpha` (0–1) over an opaque `ground`: what the eye sees, for contrast checks. */
export function composite(color: Hex, alpha: number, ground: Hex): Hex {
  const top = hexToRgb(color);
  const bottom = hexToRgb(ground);
  const mix = (front: number, back: number) => front * alpha + back * (1 - alpha);
  return rgbToHex({ r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b) });
}

// ───────────────────────────── OKLCH ─────────────────────────────

export function hexToOklch(hex: Hex): Oklch {
  const { r, g, b } = hexToRgb(hex);
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const okL = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const okA = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const okB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const hue = (Math.atan2(okB, okA) * 180) / Math.PI;
  return { l: okL, c: Math.hypot(okA, okB), h: hue < 0 ? hue + 360 : hue };
}

function oklchToLinear({ l, c, h }: Oklch): [number, number, number] {
  const radians = (h * Math.PI) / 180;
  const a = c * Math.cos(radians);
  const b = c * Math.sin(radians);
  const l1 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m1 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s1 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1,
    -1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1,
    -0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1,
  ];
}

const GAMUT_EPSILON = 0.0001;
const CHROMA_STEPS = 24;

function isInGamut(channels: readonly number[]): boolean {
  return channels.every((value) => value >= -GAMUT_EPSILON && value <= 1 + GAMUT_EPSILON);
}

/** OKLCH → hex, reducing chroma (keeping lightness and hue) until the colour fits in sRGB. */
export function oklchToHex(color: Oklch): Hex {
  const lightness = Math.min(Math.max(color.l, 0), 1);
  let chroma = Math.max(color.c, 0);
  let channels = oklchToLinear({ l: lightness, c: chroma, h: color.h });
  for (let step = 0; step < CHROMA_STEPS && !isInGamut(channels); step += 1) {
    chroma *= 0.85;
    channels = oklchToLinear({ l: lightness, c: chroma, h: color.h });
  }
  const [r, g, b] = channels.map((value) => fromLinear(Math.min(Math.max(value, 0), 1)));
  return rgbToHex({ r, g, b });
}

/** The same hue at another OKLCH lightness, its chroma scaled and kept under `maxChroma`. */
export function withLightness(hex: Hex, lightness: number, chromaScale = 1, maxChroma = Number.POSITIVE_INFINITY): Hex {
  const color = hexToOklch(hex);
  return oklchToHex({ l: lightness, c: Math.min(color.c * chromaScale, maxChroma), h: color.h });
}

export type Direction = "darker" | "lighter";

const LIGHTNESS_STEP = 0.005;

/**
 * Walks `hex` darker or lighter in OKLCH, keeping its hue, until it reaches `target` contrast
 * against every colour in `against`. Returns the first passing colour, or the end of the walk
 * (black or white side) when none passes.
 */
export function adjustForContrast(hex: Hex, against: readonly Hex[], target: number, direction: Direction): Hex {
  const start = hexToOklch(hex);
  const sign = direction === "darker" ? -1 : 1;
  let candidate = hex;
  for (let lightness = start.l; lightness >= 0 && lightness <= 1; lightness += sign * LIGHTNESS_STEP) {
    candidate = oklchToHex({ l: lightness, c: start.c, h: start.h });
    if (against.every((ground) => contrastRatio(candidate, ground) >= target)) return candidate;
  }
  return candidate;
}

/** The lowest contrast of `hex` against any of `grounds`. */
export function minContrast(hex: Hex, grounds: readonly Hex[]): number {
  return Math.min(...grounds.map((ground) => contrastRatio(hex, ground)));
}

/** Whichever of `light` and `dark` reads better on `ground`. */
export function bestTextOn(ground: Hex, light: Hex, dark: Hex): Hex {
  return contrastRatio(light, ground) >= contrastRatio(dark, ground) ? light : dark;
}

/** True when `hex` is a dark colour (luminance below the point where white and black text tie). */
export function isDark(hex: Hex): boolean {
  return relativeLuminance(hex) < 0.179;
}
