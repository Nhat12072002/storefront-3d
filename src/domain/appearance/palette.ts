/**
 * Builds a whole palette from the three choices of the Basics panel: light or dark, a ground tone
 * and an accent. Every colour is derived in OKLCH from those inputs and then walked lighter or
 * darker until it meets its WCAG target against the grounds it is used on (contrast.ts lists the
 * pairs), so a palette made here passes AA by construction. Hand-tuned templates start from it too.
 */
import {
  AA_NON_TEXT,
  adjustForContrast,
  hexToOklch,
  relativeLuminance,
  withLightness,
  type Hex,
} from "./color";
import type { ColorTokens, Mode } from "./schema";

/** Aim a little above AA, so rounding in a browser never tips a pair under the line. */
const TEXT_TARGET = 4.6;
const NON_TEXT_TARGET = AA_NON_TEXT + 0.1;

/** Status hues as on the default theme: moss green, ochre, brick red. */
/** Text keeps a hint of the ground hue; strong grounds (Prussian blue) must not tint it. */
const INK_CHROMA = 0.03;
const MUTED_CHROMA = 0.055;

const STATUS_ON_PAGE = { success: "#36603a", warning: "#7d4b00", error: "#93331d" } as const satisfies Record<string, Hex>;
const STATUS_ON_BAND = { success: "#8fc28f", warning: "#dcb15e", error: "#e9a48d" } as const satisfies Record<string, Hex>;

export interface NeutralTones {
  stone: Hex;
  surface: Hex;
  ink: Hex;
  inkMuted: Hex;
  controlOnLight: Hex;
  band: Hex;
  inkRaised: Hex;
  paper: Hex;
  paperMuted: Hex;
  controlOnDark: Hex;
}

/** The neutral tones of a light theme: a light page with dark text, and a dark band. */
function lightNeutrals(ground: Hex): NeutralTones {
  const { l } = hexToOklch(ground);
  const stone = ground;
  const surface = withLightness(ground, l - 0.034);
  const ink = withLightness(ground, 0.255, 1.4, INK_CHROMA);
  const inkRaised = withLightness(ink, 0.3);
  const paper = withLightness(ground, Math.max(0.962, l + 0.06), 0.45);
  const pageGrounds = [stone, surface];
  const bandGrounds = [ink, inkRaised];
  return {
    stone,
    surface,
    ink,
    inkMuted: adjustForContrast(withLightness(ground, 0.52, 1.6, MUTED_CHROMA), pageGrounds, TEXT_TARGET, "darker"),
    controlOnLight: adjustForContrast(withLightness(ground, 0.64, 1.4, MUTED_CHROMA), pageGrounds, NON_TEXT_TARGET, "darker"),
    band: ink,
    inkRaised,
    paper,
    paperMuted: adjustForContrast(withLightness(ground, 0.62, 1.4, MUTED_CHROMA), bandGrounds, TEXT_TARGET, "lighter"),
    controlOnDark: adjustForContrast(withLightness(ground, 0.5, 1.2, MUTED_CHROMA), bandGrounds, NON_TEXT_TARGET, "lighter"),
  };
}

/** The neutral tones of a dark theme: a dark page with light text, and a band darker still. */
function darkNeutrals(ground: Hex): NeutralTones {
  const { l } = hexToOklch(ground);
  const stone = ground;
  const surface = withLightness(ground, l + 0.04);
  const band = withLightness(ground, Math.max(0.12, l - 0.06));
  const inkRaised = withLightness(band, Math.max(0.12, l - 0.06) + 0.05);
  const text = withLightness(ground, 0.94, 0.6, INK_CHROMA);
  const pageGrounds = [stone, surface];
  const bandGrounds = [band, inkRaised];
  return {
    stone,
    surface,
    ink: text,
    inkMuted: adjustForContrast(withLightness(ground, 0.68, 1.4, MUTED_CHROMA), pageGrounds, TEXT_TARGET, "lighter"),
    controlOnLight: adjustForContrast(withLightness(ground, 0.48, 1.2, MUTED_CHROMA), pageGrounds, NON_TEXT_TARGET, "lighter"),
    band,
    inkRaised,
    paper: text,
    paperMuted: adjustForContrast(withLightness(ground, 0.68, 1.4, MUTED_CHROMA), bandGrounds, TEXT_TARGET, "lighter"),
    controlOnDark: adjustForContrast(withLightness(ground, 0.48, 1.2, MUTED_CHROMA), bandGrounds, NON_TEXT_TARGET, "lighter"),
  };
}

export type AccentTones = Pick<ColorTokens, "blueprint" | "blueprintStrong" | "blueprintSoft" | "blueprintMist" | "onBlueprint">;

/**
 * The accent family from one colour. Light themes put light text on the accent (the colour is
 * darkened until it carries it); dark themes put dark text on a lighter accent. "Strong" is the
 * accent as text on the page grounds and the fill on hover, "soft" the accent on bands, "mist" the
 * secondary text on an accent band.
 */
export function deriveAccent(accent: Hex, mode: Mode, neutrals: NeutralTones): AccentTones {
  const pageGrounds = [neutrals.stone, neutrals.surface];
  const bandGrounds = [neutrals.band, neutrals.inkRaised];
  const soft = (base: Hex) => adjustForContrast(withLightness(base, 0.8, 0.9), bandGrounds, TEXT_TARGET, "lighter");

  if (mode === "light") {
    const onBlueprint = neutrals.paper;
    const fill = adjustForContrast(adjustForContrast(accent, [onBlueprint], TEXT_TARGET, "darker"), pageGrounds, NON_TEXT_TARGET, "darker");
    const { l } = hexToOklch(fill);
    return {
      blueprint: fill,
      blueprintStrong: adjustForContrast(withLightness(fill, l - 0.06), [...pageGrounds, onBlueprint], TEXT_TARGET, "darker"),
      blueprintSoft: soft(fill),
      blueprintMist: adjustForContrast(withLightness(fill, 0.92, 0.35), [fill], TEXT_TARGET, "lighter"),
      onBlueprint,
    };
  }

  const onBlueprint = relativeLuminance(neutrals.band) <= relativeLuminance(neutrals.stone) ? neutrals.band : neutrals.stone;
  const fill = adjustForContrast(adjustForContrast(accent, [onBlueprint], TEXT_TARGET, "lighter"), pageGrounds, NON_TEXT_TARGET, "lighter");
  const { l } = hexToOklch(fill);
  return {
    blueprint: fill,
    blueprintStrong: adjustForContrast(withLightness(fill, l + 0.06), [...pageGrounds, onBlueprint], TEXT_TARGET, "lighter"),
    blueprintSoft: soft(fill),
    blueprintMist: adjustForContrast(withLightness(fill, 0.32, 0.8), [fill], TEXT_TARGET, "darker"),
    onBlueprint,
  };
}

type StatusTones = Pick<
  ColorTokens,
  "successOnLight" | "warningOnLight" | "errorOnLight" | "successOnDark" | "warningOnDark" | "errorOnDark"
>;

function deriveStatus(mode: Mode, neutrals: NeutralTones): StatusTones {
  const pageGrounds = [neutrals.stone, neutrals.surface];
  const bandGrounds = [neutrals.band, neutrals.inkRaised];
  const onPage = (light: Hex, dark: Hex) =>
    mode === "light"
      ? adjustForContrast(light, pageGrounds, TEXT_TARGET, "darker")
      : adjustForContrast(dark, pageGrounds, TEXT_TARGET, "lighter");
  const onBand = (dark: Hex) => adjustForContrast(dark, bandGrounds, TEXT_TARGET, "lighter");
  return {
    successOnLight: onPage(STATUS_ON_PAGE.success, STATUS_ON_BAND.success),
    warningOnLight: onPage(STATUS_ON_PAGE.warning, STATUS_ON_BAND.warning),
    errorOnLight: onPage(STATUS_ON_PAGE.error, STATUS_ON_BAND.error),
    successOnDark: onBand(STATUS_ON_BAND.success),
    warningOnDark: onBand(STATUS_ON_BAND.warning),
    errorOnDark: onBand(STATUS_ON_BAND.error),
  };
}

export interface PaletteInput {
  mode: Mode;
  /** The page ground. */
  ground: Hex;
  accent: Hex;
}

/** Every colour token from a mode, a ground and an accent. */
export function buildPalette({ mode, ground, accent }: PaletteInput): ColorTokens {
  const neutrals = mode === "light" ? lightNeutrals(ground) : darkNeutrals(ground);
  return { ...neutrals, ...deriveAccent(accent, mode, neutrals), ...deriveStatus(mode, neutrals) };
}

/** Replace the accent family of a palette, keeping its neutrals and status colours. */
export function withAccent(colors: ColorTokens, accent: Hex, mode: Mode): ColorTokens {
  return { ...colors, ...deriveAccent(accent, mode, colors) };
}
