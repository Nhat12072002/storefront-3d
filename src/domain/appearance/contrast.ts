/**
 * Which palette colour plays which role on each of the four grounds, and the WCAG 2.2 AA checks
 * that follow from it. The role map is the TypeScript twin of the `ground-*` utilities in
 * src/app/globals.css (tests/unit/appearance-css.test.ts reads that file and holds them together),
 * so the editor checks exactly the pairs a visitor will see.
 */
import { AA_NON_TEXT, AA_TEXT, composite, contrastRatio, type Hex } from "./color";
import type { Appearance, ColorToken } from "./schema";

export const GROUNDS = ["stone", "surface", "ink", "blueprint"] as const;
export type GroundName = (typeof GROUNDS)[number];

export const GROUND_LABELS: Record<GroundName, string> = {
  stone: "Page ground",
  surface: "Raised ground",
  ink: "Band",
  blueprint: "Accent band",
};

/** A palette colour, optionally drawn at an opacity over the ground (control rules on an accent band). */
export type RoleSource = ColorToken | { token: ColorToken; alpha: number };

export const ROLES = [
  "ground",
  "fg",
  "fgMuted",
  "control",
  "field",
  "ring",
  "accent",
  "accentLine",
  "accentFill",
  "accentFillHover",
  "onAccent",
  "success",
  "warning",
  "error",
] as const;
export type Role = (typeof ROLES)[number];

const PAGE_ROLES = {
  fg: "ink",
  fgMuted: "inkMuted",
  control: "controlOnLight",
  ring: "blueprint",
  accent: "blueprintStrong",
  accentLine: "blueprint",
  accentFill: "blueprint",
  accentFillHover: "blueprintStrong",
  onAccent: "onBlueprint",
  success: "successOnLight",
  warning: "warningOnLight",
  error: "errorOnLight",
} as const satisfies Partial<Record<Role, RoleSource>>;

/** Opacity of the control rule on an accent band (globals.css: 80 % of the text colour). */
export const ACCENT_BAND_CONTROL_ALPHA = 0.8;

export const GROUND_ROLES: Record<GroundName, Record<Role, RoleSource>> = {
  stone: { ground: "stone", field: "surface", ...PAGE_ROLES },
  surface: { ground: "surface", field: "stone", ...PAGE_ROLES },
  ink: {
    ground: "band",
    fg: "paper",
    fgMuted: "paperMuted",
    control: "controlOnDark",
    field: "inkRaised",
    ring: "blueprintSoft",
    accent: "blueprintSoft",
    accentLine: "blueprintSoft",
    accentFill: "blueprint",
    accentFillHover: "blueprintStrong",
    onAccent: "onBlueprint",
    success: "successOnDark",
    warning: "warningOnDark",
    error: "errorOnDark",
  },
  blueprint: {
    ground: "blueprint",
    fg: "onBlueprint",
    fgMuted: "blueprintMist",
    control: { token: "onBlueprint", alpha: ACCENT_BAND_CONTROL_ALPHA },
    field: "blueprintStrong",
    ring: "onBlueprint",
    accent: "onBlueprint",
    accentLine: "onBlueprint",
    accentFill: "onBlueprint",
    accentFillHover: "stone",
    onAccent: "blueprintStrong",
    success: "onBlueprint",
    warning: "onBlueprint",
    error: "onBlueprint",
  },
};

/** The colour a role shows on a ground: opaque palette colours as they are, translucent ones composited. */
export function resolveRole(colors: Appearance["colors"], ground: GroundName, role: Role): Hex {
  const roles = GROUND_ROLES[ground];
  const source = roles[role];
  if (typeof source === "string") return colors[source];
  const groundSource = roles.ground;
  const groundHex = typeof groundSource === "string" ? colors[groundSource] : colors[groundSource.token];
  return composite(colors[source.token], source.alpha, groundHex);
}

export interface ContrastCheck {
  /** "ink:fgMuted": stable across edits, for keys and tests. */
  id: string;
  ground: GroundName;
  /** What a person reads in the report: "Secondary text". */
  label: string;
  foreground: Hex;
  background: Hex;
  ratio: number;
  target: typeof AA_TEXT | typeof AA_NON_TEXT;
  passes: boolean;
}

interface CheckSpec {
  key: string;
  label: string;
  foreground: Role;
  background: Role;
  target: typeof AA_TEXT | typeof AA_NON_TEXT;
}

const CHECKS: readonly CheckSpec[] = [
  { key: "fg", label: "Text", foreground: "fg", background: "ground", target: AA_TEXT },
  { key: "fgMuted", label: "Secondary text", foreground: "fgMuted", background: "ground", target: AA_TEXT },
  { key: "accent", label: "Accent text and links", foreground: "accent", background: "ground", target: AA_TEXT },
  { key: "success", label: "Success messages", foreground: "success", background: "ground", target: AA_TEXT },
  { key: "warning", label: "Warnings", foreground: "warning", background: "ground", target: AA_TEXT },
  { key: "error", label: "Error messages", foreground: "error", background: "ground", target: AA_TEXT },
  { key: "fieldText", label: "Text in fields", foreground: "fg", background: "field", target: AA_TEXT },
  { key: "fieldHint", label: "Placeholders in fields", foreground: "fgMuted", background: "field", target: AA_TEXT },
  { key: "button", label: "Button label", foreground: "onAccent", background: "accentFill", target: AA_TEXT },
  { key: "buttonHover", label: "Button label on hover", foreground: "onAccent", background: "accentFillHover", target: AA_TEXT },
  { key: "control", label: "Field and control rules", foreground: "control", background: "ground", target: AA_NON_TEXT },
  { key: "controlOnField", label: "Field rule against its fill", foreground: "control", background: "field", target: AA_NON_TEXT },
  { key: "ring", label: "Focus ring", foreground: "ring", background: "ground", target: AA_NON_TEXT },
  { key: "accentLine", label: "Accent rules and marks", foreground: "accentLine", background: "ground", target: AA_NON_TEXT },
];

/** Every pair a visitor sees on every ground, with its ratio. Same colours checked once per ground. */
export function contrastChecks(appearance: Appearance): ContrastCheck[] {
  const checks: ContrastCheck[] = [];
  for (const ground of GROUNDS) {
    const seen = new Set<string>();
    for (const spec of CHECKS) {
      const foreground = resolveRole(appearance.colors, ground, spec.foreground);
      const background = resolveRole(appearance.colors, ground, spec.background);
      const pairKey = `${foreground}/${background}/${spec.target}`;
      if (seen.has(pairKey)) continue;
      seen.add(pairKey);
      const ratio = contrastRatio(foreground, background);
      checks.push({
        id: `${ground}:${spec.key}`,
        ground,
        label: spec.label,
        foreground,
        background,
        ratio,
        target: spec.target,
        passes: ratio >= spec.target,
      });
    }
  }
  return checks;
}

export function failingChecks(appearance: Appearance): ContrastCheck[] {
  return contrastChecks(appearance).filter((check) => !check.passes);
}

/** "Secondary text on the band": how one failing pair is named in a message. */
export function describeCheck(check: Pick<ContrastCheck, "label" | "ground">): string {
  return `${check.label} on the ${GROUND_LABELS[check.ground].toLowerCase()}`;
}
