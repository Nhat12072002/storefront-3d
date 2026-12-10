import { describe, expect, it } from "vitest";

import { DEFAULT_SEASONS } from "@/domain/seasons";
import { MAX_SEASONS_JSON_BYTES, readSeasonsJson } from "@/lib/validation/admin/seasons";

/**
 * The seasons editor posts one JSON document. Junk is refused before parsing; a document that does
 * not fit the schema comes back with each problem keyed where the editor shows it and described
 * with the season's name.
 */
describe("reading the seasons the editor sends", () => {
  it("accepts the shipped seasons", () => {
    const read = readSeasonsJson(JSON.stringify(DEFAULT_SEASONS));
    expect(read.ok).toBe(true);
    if (read.ok) expect(read.settings).toEqual(DEFAULT_SEASONS);
  });

  it("refuses what is not a document, before parsing anything large", () => {
    for (const value of [undefined, 42, "{", "x".repeat(MAX_SEASONS_JSON_BYTES + 1)]) {
      const read = readSeasonsJson(value);
      expect(read).toMatchObject({ ok: false, problems: [], fieldErrors: {} });
    }
  });

  it("keys every problem by its place and names the season", () => {
    const settings = structuredClone(DEFAULT_SEASONS) as unknown as {
      seasons: Record<string, { ribbon: Record<string, unknown>; leadDays: number; tint: string }>;
    };
    settings.seasons.tet.ribbon = { enabled: true, text: "", linkLabel: "Shop", href: "javascript:alert(1)" };
    settings.seasons.christmas.leadDays = 90;
    settings.seasons.valentine.tint = "pink";
    const read = readSeasonsJson(JSON.stringify(settings));
    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.message).toBe("Some seasons need a fix before they can be saved.");
    expect(Object.keys(read.fieldErrors).sort()).toEqual(["christmas.leadDays", "tet.ribbon.href", "tet.ribbon.text", "valentine.tint"]);
    expect(read.problems).toContain("Tết Nguyên Đán, ribbon href: Use a path in the store, such as /shop, or an https address.");
    expect(read.problems).toContain("Tết Nguyên Đán, ribbon text: Write the ribbon's text, or switch the ribbon off.");
    expect(read.problems.some((problem) => problem.startsWith("Christmas, lead days: "))).toBe(true);
    expect(read.problems).toContain("Valentine's Day, tint: Use a six-digit hex colour, such as #c8102e.");
  });

  it("refuses another version and a season it does not know", () => {
    expect(readSeasonsJson(JSON.stringify({ ...DEFAULT_SEASONS, version: 2 })).ok).toBe(false);
    const extra = { ...DEFAULT_SEASONS, seasons: { ...DEFAULT_SEASONS.seasons, easter: DEFAULT_SEASONS.seasons.tet } };
    expect(readSeasonsJson(JSON.stringify(extra)).ok).toBe(false);
  });
});
