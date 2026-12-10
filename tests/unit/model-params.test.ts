import { describe, expect, it } from "vitest";

import { familyParamSchemas, PROCEDURAL_FAMILIES } from "@/lib/three/model-descriptor";
import { FAMILY_PARAM_FIELDS, readFamilyParams } from "@/lib/three/model-params";

describe("FAMILY_PARAM_FIELDS", () => {
  it.each(PROCEDURAL_FAMILIES)("describes every param of %s, with defaults the schema accepts", (family) => {
    const fields = FAMILY_PARAM_FIELDS[family];
    expect(fields.map((field) => field.name)).toEqual(Object.keys(familyParamSchemas[family].shape));
    const defaults = Object.fromEntries(fields.map((field) => [field.name, field.defaultValue]));
    expect(familyParamSchemas[family].parse({})).toEqual(defaults);
    for (const field of fields) {
      expect(field.options).toContain(field.defaultValue);
      for (const option of field.options) {
        expect(familyParamSchemas[family].safeParse({ [field.name]: option }).success).toBe(true);
      }
    }
  });

  it("reads enums and sets of numbers as choices, booleans as switches", () => {
    const fields = Object.fromEntries(FAMILY_PARAM_FIELDS.amplifier.map((field) => [field.name, field]));
    expect(fields.style).toEqual({ name: "style", kind: "choice", options: ["integrated", "tube", "dac"], defaultValue: "integrated" });
    expect(fields.knobs).toEqual({ name: "knobs", kind: "choice", options: [1, 2, 3], defaultValue: 2 });
    expect(fields.meters).toEqual({ name: "meters", kind: "switch", options: [false, true], defaultValue: false });
  });
});

describe("readFamilyParams", () => {
  it("reads posted text into typed params: a missing choice takes its default, a missing switch is off", () => {
    expect(readFamilyParams("bookshelf-speaker", { format: "tower", drivers: "3", grille: "on" })).toEqual({
      ok: true,
      params: { format: "tower", drivers: 3, grille: true, pair: false },
    });
    expect(readFamilyParams("bookshelf-speaker", { format: "", pair: "true" })).toEqual({
      ok: true,
      params: { format: "bookshelf", drivers: 2, grille: false, pair: true },
    });
  });

  it("ignores keys the family does not have", () => {
    expect(readFamilyParams("soundbar", { length: "full", cupShape: "round" })).toEqual({
      ok: true,
      params: { length: "full", fabric: false },
    });
  });

  it("names each param whose value the family does not offer", () => {
    expect(readFamilyParams("amplifier", { style: "valve", knobs: "4" })).toEqual({
      ok: false,
      errors: { style: "Choose one of the listed options", knobs: "Choose one of the listed options" },
    });
  });
});
