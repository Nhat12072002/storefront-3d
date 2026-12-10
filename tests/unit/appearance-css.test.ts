import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  ACCENT_SWATCHES,
  appearanceAttributes,
  appearanceStylesheet,
  appearanceVariables,
  applyAccent,
  applyCorners,
  applyDensity,
  applyFontPairing,
  applyGround,
  applyMode,
  COLOR_VARIABLES,
  contrastChecks,
  CORNER_PRESETS,
  currentCorners,
  currentDensity,
  currentPairing,
  DEFAULT_APPEARANCE,
  DENSITY_PRESETS,
  describeCheck,
  fluidClamp,
  FONT_PAIRINGS,
  generateTypeScale,
  getTemplate,
  GROUND_ROLES,
  GROUND_TONES,
  GROUNDS,
  MODES,
  ROLES,
  STORE_SCOPE_SELECTOR,
  templateBase,
  TYPE_STEPS,
  type Appearance,
  type GroundName,
  type RoleSource,
} from "@/domain/appearance";

/**
 * The appearance and src/app/globals.css describe the same design twice: the CSS ships the default
 * values, and css.ts writes a saved appearance under the same names. These tests read the
 * stylesheet itself, so neither side can drift: the default appearance must print exactly what
 * globals.css declares, and the role map the contrast checks use must be the one the ground
 * utilities apply. Then the Basics: every combination they can make must still pass AA.
 */

const GLOBALS_CSS = readFileSync(path.resolve("src/app/globals.css"), "utf8");

/** `--name: value;` declarations directly inside the first block that starts with `opening`. */
function declarations(opening: string): Map<string, string> {
  const start = GLOBALS_CSS.indexOf(opening);
  if (start < 0) throw new Error(`globals.css has no block ${opening}`);
  let depth = 0;
  let body = "";
  for (let index = start + opening.length; index < GLOBALS_CSS.length; index += 1) {
    const char = GLOBALS_CSS[index];
    if (char === "{") depth += 1;
    else if (char === "}") {
      if (depth === 0) break;
      depth -= 1;
    } else if (depth === 0) body += char;
  }
  const result = new Map<string, string>();
  for (const match of body.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    result.set(match[1], match[2].trim().replace(/\s+/g, " "));
  }
  return result;
}

const THEME = declarations("@theme static {");
const ROOT_BASE = declarations(":root {");
const SHIPPED = new Map([...THEME, ...ROOT_BASE]);

/** Variables css.ts re-declares on purpose; globals.css derives them from another token. */
const DERIVED_IN_CSS = new Set(["--default-border-width", "--color-scrim"]);

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function expectedRoleCss(source: RoleSource): string {
  if (typeof source === "string") return `var(--color-${kebab(source)})`;
  return `color-mix(in srgb, var(--color-${kebab(source.token)}) ${Math.round(source.alpha * 100)}%, transparent)`;
}

describe("the default appearance is what globals.css ships", () => {
  const variables = appearanceVariables(DEFAULT_APPEARANCE);

  it.each(Object.entries(variables).filter(([name]) => !DERIVED_IN_CSS.has(name)))("%s", (name, value) => {
    // A step without tracking in globals.css has none: 0em is the same letter spacing.
    if (name.endsWith("--letter-spacing") && !SHIPPED.has(name)) {
      expect(value).toBe("0em");
      return;
    }
    expect(SHIPPED.get(name), `${name} is missing from globals.css`).toBeDefined();
    expect(value).toBe(SHIPPED.get(name));
  });

  it("prints every colour token of the palette", () => {
    for (const variable of Object.values(COLOR_VARIABLES)) expect(THEME.has(variable), variable).toBe(true);
  });

  it("re-declares the derived ones with their resolved values", () => {
    expect(variables["--default-border-width"]).toBe("1px");
    expect(variables["--color-scrim"]).toBe(`color-mix(in srgb, ${DEFAULT_APPEARANCE.colors.band} 56%, transparent)`);
    expect(THEME.get("--default-border-width")).toBe("var(--rule-width)");
  });
});

describe("the contrast role map is the ground utilities", () => {
  const roleNames: Record<string, string> = Object.fromEntries(ROLES.map((role) => [role, `--color-${kebab(role)}`]));

  it.each([...GROUNDS])("ground-%s", (ground: GroundName) => {
    const utility = declarations(`@utility ground-${ground} {`);
    for (const role of ROLES) {
      expect(utility.get(roleNames[role]), `${ground} ${role}`).toBe(expectedRoleCss(GROUND_ROLES[ground][role]));
    }
  });

  it("the stone ground is also the :root default", () => {
    for (const role of ROLES) expect(THEME.get(roleNames[role]), role).toBe(expectedRoleCss(GROUND_ROLES.stone[role]));
  });
});

describe("appearanceStylesheet", () => {
  const dark = getTemplate("dark-studio").appearance;

  it("scopes the tokens to the store's root, never the admin", () => {
    const css = appearanceStylesheet(dark);
    expect(STORE_SCOPE_SELECTOR).toBe(':root:not([data-area="admin"])');
    expect(css.startsWith(`${STORE_SCOPE_SELECTOR}{`)).toBe(true);
    expect(css).toContain(`--color-stone:${dark.colors.stone}`);
    expect(css).toContain("--scheme-page:dark");
    expect(css).not.toMatch(/[<>]/);
  });

  it("turns shapes and fields into their CSS switches", () => {
    const variables = appearanceVariables(dark);
    expect(variables["--radius-button"]).toBe("999px");
    expect(variables["--field-fill"]).toBe("0%");
    expect(variables["--field-edge"]).toBe("100%");
    expect(appearanceVariables(DEFAULT_APPEARANCE)["--radius-button"]).toBe("2px");
  });

  it("clamps weights into what the family can draw", () => {
    const signal = structuredClone(getTemplate("signal").appearance);
    signal.type.weights.displayXl = 900;
    expect(appearanceVariables(signal)["--text-display-xl--font-weight"]).toBe("700");
  });

  it("marks the document for CSS and scripts", () => {
    expect(appearanceAttributes(DEFAULT_APPEARANCE)).toEqual({ "data-theme": "measured", "data-mode": "light", "data-motion": undefined });
    const calm = structuredClone(dark);
    calm.motion.reduceEffects = true;
    expect(appearanceAttributes(calm)["data-motion"]).toBe("reduced");
  });
});

describe("fluid sizes", () => {
  it("writes a fixed size when the two ends meet", () => {
    expect(fluidClamp(0.75, 0.75)).toBe("0.75rem");
  });

  it("matches the ramp of globals.css between 390 and 1440 px", () => {
    expect(fluidClamp(1, 1.0625)).toBe(THEME.get("--text-body"));
    expect(fluidClamp(1.25, 4)).toBe(THEME.get("--spacing-margin"));
  });

  it("generates a scale that only grows, step by step, and keeps phones readable", () => {
    const steps = generateTypeScale({ baseRem: 1.0625, ratio: 1.3, mobileRatio: 1.18 }, DEFAULT_APPEARANCE.type.steps);
    const sizes = TYPE_STEPS.map((step) => steps[step].max);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    for (const step of TYPE_STEPS) {
      expect(steps[step].min).toBeLessThanOrEqual(steps[step].max);
      expect(steps[step].min).toBeGreaterThanOrEqual(0.75);
      expect(steps[step].lineHeight).toBe(DEFAULT_APPEARANCE.type.steps[step].lineHeight);
    }
    expect(steps.body.min).toBe(1);
  });
});

function failures(appearance: Appearance): string[] {
  return contrastChecks(appearance)
    .filter((check) => !check.passes)
    .map((check) => `${describeCheck(check)} ${check.ratio.toFixed(2)}`);
}

describe("the Basics never make an illegible store", () => {
  const cases = MODES.flatMap((mode) =>
    GROUND_TONES[mode].flatMap((tone) => ACCENT_SWATCHES.map((swatch) => [mode, tone.label, swatch.label, tone.hex, swatch.hex] as const)),
  );

  it.each(cases)("%s, %s ground, %s accent", (mode, _tone, _accent, ground, accent) => {
    const appearance = applyAccent(applyGround(applyMode(DEFAULT_APPEARANCE, mode), ground), accent);
    expect(failures(appearance)).toEqual([]);
  });

  it.each(["#ffffff", "#000000", "#808080", "#ff00ff", "#00ff00", "#f7e600"] as const)("an extreme accent, %s, on both modes", (accent) => {
    for (const mode of MODES) expect(failures(applyAccent(applyMode(DEFAULT_APPEARANCE, mode), accent))).toEqual([]);
  });
});

describe("the Basics read back what they set", () => {
  it("font pairings", () => {
    for (const pairing of FONT_PAIRINGS) expect(currentPairing(applyFontPairing(DEFAULT_APPEARANCE, pairing))).toBe(pairing);
  });

  it("corners", () => {
    for (const preset of CORNER_PRESETS) expect(currentCorners(applyCorners(DEFAULT_APPEARANCE, preset.id))).toBe(preset.id);
    expect(currentCorners(DEFAULT_APPEARANCE)).toBe("drafted");
  });

  it("density", () => {
    for (const preset of DENSITY_PRESETS) expect(currentDensity(applyDensity(DEFAULT_APPEARANCE, preset.id))).toBe(preset.id);
    expect(currentDensity(DEFAULT_APPEARANCE)).toBe("regular");
    const compact = applyDensity(DEFAULT_APPEARANCE, "compact");
    expect(compact.space.section.max).toBeLessThan(DEFAULT_APPEARANCE.space.section.max);
    // Margins move half as far as the vertical rhythm.
    expect(compact.space.margin.max / DEFAULT_APPEARANCE.space.margin.max).toBeCloseTo(0.9, 3);
  });

  it("a mode flip keeps the accent's hue and resets the stage for the new ground", () => {
    const dark = applyMode(DEFAULT_APPEARANCE, "dark");
    expect(dark.mode).toBe("dark");
    expect(dark.colors.stone).toBe(GROUND_TONES.dark[0].hex);
    expect(dark.stage.exposure).toBeGreaterThan(1);
    expect(applyMode(dark, "light").colors.stone).toBe(GROUND_TONES.light[0].hex);
  });

  it("a reset goes back to the template as it ships", () => {
    const edited = applyCorners(getTemplate("warm-analog").appearance, "square");
    expect(templateBase(edited)).toBe(getTemplate("warm-analog").appearance);
  });
});
