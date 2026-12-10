import { describe, expect, it } from "vitest";

import {
  APPEARANCE_TEMPLATES,
  appearanceSchema,
  contrastChecks,
  DEFAULT_APPEARANCE,
  describeCheck,
  FONT_FAMILIES,
  getTemplate,
  parseAppearance,
  sameAppearance,
  TEMPLATE_IDS,
  type Appearance,
} from "@/domain/appearance";
import {
  APPEARANCE_FILE_FORMAT,
  appearanceFileName,
  contrastBlockMessage,
  contrastProblems,
  parseAppearanceFile,
  readAppearanceJson,
  toAppearanceFile,
} from "@/lib/validation/admin/appearance";

/**
 * The appearance document: the schema every stored, imported and posted appearance passes, the
 * theme file around it, and the six templates, each of which must be complete and pass WCAG 2.2 AA
 * on every ground before it is offered.
 */

function clone(appearance: Appearance): Record<string, unknown> {
  return structuredClone(appearance) as unknown as Record<string, unknown>;
}

describe("appearanceSchema", () => {
  it("accepts the default appearance as it is", () => {
    expect(appearanceSchema.parse(DEFAULT_APPEARANCE)).toEqual(DEFAULT_APPEARANCE);
  });

  it("lowercases hex colours and refuses anything else", () => {
    const upper = clone(DEFAULT_APPEARANCE);
    (upper.colors as Record<string, string>).stone = "#DFDEDB";
    expect(parseAppearance(upper)?.colors.stone).toBe("#dfdedb");

    for (const value of ["#dfd", "dfdedb", "rgb(0,0,0)", "#dfdedb; } body { display: none", ""]) {
      const bad = clone(DEFAULT_APPEARANCE);
      (bad.colors as Record<string, string>).ink = value;
      expect(parseAppearance(bad), value).toBeNull();
    }
  });

  it("is strict: an unknown key is an error, not ignored", () => {
    expect(parseAppearance({ ...clone(DEFAULT_APPEARANCE), extra: true })).toBeNull();
    const extraColor = clone(DEFAULT_APPEARANCE);
    (extraColor.colors as Record<string, string>).violet = "#7f00ff";
    expect(parseAppearance(extraColor)).toBeNull();
  });

  it("needs every token", () => {
    const missing = clone(DEFAULT_APPEARANCE);
    delete (missing.colors as Record<string, string>).band;
    expect(parseAppearance(missing)).toBeNull();
  });

  it("keeps numbers inside their limits", () => {
    const huge = structuredClone(DEFAULT_APPEARANCE);
    huge.type.steps.body.max = 40;
    expect(parseAppearance(huge)).toBeNull();

    const negative = structuredClone(DEFAULT_APPEARANCE);
    negative.shape.radiusXs = -1;
    expect(parseAppearance(negative)).toBeNull();

    const fractionalWeight = structuredClone(DEFAULT_APPEARANCE);
    fractionalWeight.type.weights.body = 400.5;
    expect(parseAppearance(fractionalWeight)).toBeNull();

    const wideRule = clone(DEFAULT_APPEARANCE);
    (wideRule.lines as Record<string, number>).width = 3;
    expect(parseAppearance(wideRule)).toBeNull();
  });

  it("keeps the phone size at or under the wide-screen size", () => {
    const inverted = structuredClone(DEFAULT_APPEARANCE);
    inverted.type.steps.title = { ...inverted.type.steps.title, min: 3, max: 2 };
    expect(parseAppearance(inverted)).toBeNull();

    const space = structuredClone(DEFAULT_APPEARANCE);
    space.space.section = { min: 8, max: 4 };
    expect(parseAppearance(space)).toBeNull();
  });

  it("only names fonts the store serves and templates it knows", () => {
    const font = clone(DEFAULT_APPEARANCE);
    (font.type as Record<string, unknown>).display = "comic-sans";
    expect(parseAppearance(font)).toBeNull();

    const template = clone(DEFAULT_APPEARANCE);
    template.template = "brutalist";
    expect(parseAppearance(template)).toBeNull();
  });

  it("refuses another version", () => {
    expect(parseAppearance({ ...clone(DEFAULT_APPEARANCE), version: 2 })).toBeNull();
  });

  it("compares appearances by value, whatever the key order", () => {
    const reversed = Object.fromEntries(Object.entries(DEFAULT_APPEARANCE).reverse()) as Appearance;
    expect(Object.keys(reversed)[0]).not.toBe(Object.keys(DEFAULT_APPEARANCE)[0]);
    expect(sameAppearance(reversed, DEFAULT_APPEARANCE)).toBe(true);
    expect(sameAppearance(DEFAULT_APPEARANCE, getTemplate("signal").appearance)).toBe(false);
  });
});

describe("templates", () => {
  it("offers every template id once, in the schema's order", () => {
    expect(APPEARANCE_TEMPLATES.map((template) => template.id)).toEqual([...TEMPLATE_IDS]);
    expect(getTemplate("measured").appearance).toBe(DEFAULT_APPEARANCE);
    expect(() => getTemplate("nope" as never)).toThrow();
  });

  it.each(APPEARANCE_TEMPLATES.map((template) => [template.name, template] as const))("%s is a complete, valid appearance", (_name, template) => {
    expect(appearanceSchema.parse(template.appearance)).toEqual(template.appearance);
    expect(template.appearance.template).toBe(template.id);
    expect(template.description.length).toBeGreaterThan(20);
    expect(FONT_FAMILIES[template.appearance.type.mono].kind).toBe("mono");
    expect(FONT_FAMILIES[template.appearance.type.text].kind).not.toBe("mono");
  });

  it.each(APPEARANCE_TEMPLATES.map((template) => [template.name, template] as const))("%s passes WCAG 2.2 AA on every ground", (_name, template) => {
    const checks = contrastChecks(template.appearance);
    const failing = checks.filter((check) => !check.passes).map((check) => `${describeCheck(check)} ${check.ratio.toFixed(2)}`);
    expect(failing).toEqual([]);
    // Every ground is checked: page, raised, band and accent band.
    expect(new Set(checks.map((check) => check.ground))).toEqual(new Set(["stone", "surface", "ink", "blueprint"]));
  });

  it("are six different looks", () => {
    const grounds = new Set(APPEARANCE_TEMPLATES.map((template) => template.appearance.colors.stone));
    const accents = new Set(APPEARANCE_TEMPLATES.map((template) => template.appearance.colors.blueprint));
    expect(grounds.size).toBe(APPEARANCE_TEMPLATES.length);
    expect(accents.size).toBe(APPEARANCE_TEMPLATES.length);
    expect(APPEARANCE_TEMPLATES.some((template) => template.appearance.mode === "dark")).toBe(true);
  });
});

describe("contrast problems", () => {
  it("lists a failing pair with its ratio and target, and blocks with a count", () => {
    const faded = structuredClone(DEFAULT_APPEARANCE);
    faded.colors.inkMuted = "#b8b7b3";
    const problems = contrastProblems(faded);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0]).toMatch(/^Secondary text on the page ground: \d\.\d\d:1, needs 4\.5:1$/);
    expect(contrastBlockMessage(1)).toMatch(/^One colour pair/);
    expect(contrastBlockMessage(3)).toMatch(/^3 colour pairs/);
    expect(contrastProblems(DEFAULT_APPEARANCE)).toEqual([]);
  });
});

describe("theme files", () => {
  const exportedAt = new Date("2026-12-10T09:30:00.000Z");

  it("round-trips an appearance through export and import", () => {
    const file = toAppearanceFile(getTemplate("cyanotype").appearance, "Cyanotype", exportedAt);
    expect(file.format).toBe(APPEARANCE_FILE_FORMAT);
    const result = parseAppearanceFile(JSON.stringify(file));
    expect(result).toEqual({ ok: true, appearance: getTemplate("cyanotype").appearance, name: "Cyanotype" });
    expect(appearanceFileName(exportedAt)).toBe("sotto-appearance-2026-12-10.json");
  });

  it("takes a bare appearance written by hand", () => {
    const result = parseAppearanceFile(JSON.stringify(DEFAULT_APPEARANCE));
    expect(result).toEqual({ ok: true, appearance: DEFAULT_APPEARANCE, name: null });
  });

  it("refuses text that is not JSON, and JSON that is not a theme, in a sentence", () => {
    const notJson = parseAppearanceFile("{ nope");
    expect(notJson.ok).toBe(false);
    if (!notJson.ok) expect(notJson.message).toMatch(/not JSON/);

    const other = parseAppearanceFile(JSON.stringify({ name: "package", version: "1.0.0" }));
    expect(other.ok).toBe(false);
    if (!other.ok) expect(other.message).toMatch(/not a SOTTO theme/);
  });

  it("names the tokens that are wrong", () => {
    const file = toAppearanceFile(structuredClone(DEFAULT_APPEARANCE), "Broken", exportedAt) as unknown as {
      appearance: Record<string, unknown>;
    };
    (file.appearance.colors as Record<string, string>).ink = "black";
    (file.appearance.shape as Record<string, number>).radiusSm = 400;
    const result = parseAppearanceFile(JSON.stringify(file));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems).toEqual(
        expect.arrayContaining([expect.stringMatching(/^appearance\.colors\.ink: /), expect.stringMatching(/^appearance\.shape\.radiusSm: /)]),
      );
    }
  });

  it("refuses a file from a newer version of the format", () => {
    const file = { ...toAppearanceFile(DEFAULT_APPEARANCE, "Next", exportedAt), version: 2 };
    expect(parseAppearanceFile(JSON.stringify(file)).ok).toBe(false);
  });
});

describe("readAppearanceJson", () => {
  it("reads the editor's posted appearance", () => {
    expect(readAppearanceJson(JSON.stringify(DEFAULT_APPEARANCE))).toEqual({ ok: true, appearance: DEFAULT_APPEARANCE });
  });

  it("refuses missing, oversized and malformed input", () => {
    expect(readAppearanceJson(null).ok).toBe(false);
    expect(readAppearanceJson("x".repeat(70_000)).ok).toBe(false);
    expect(readAppearanceJson("{").ok).toBe(false);
    expect(readAppearanceJson(JSON.stringify({ version: 1 })).ok).toBe(false);
  });
});
