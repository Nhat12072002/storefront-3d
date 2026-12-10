import { describe, expect, it } from "vitest";

import {
  applySeasonMarks,
  EFFECTS_STORAGE_KEY,
  seasonMarks,
  seasonScript,
} from "@/components/seasons/season-attributes";
import { APPEARANCE_TEMPLATES, COLOR_VARIABLES, contrastChecks, contrastRatio, DEFAULT_APPEARANCE, getTemplate } from "@/domain/appearance";
import {
  ACCENT_TOKENS,
  ACCENT_VARIABLES,
  DEFAULT_SEASONS,
  EFFECT_DPR_CAP,
  EFFECT_KINDS,
  effectDraws,
  effectInk,
  effectPixelRatio,
  INTENSITIES,
  LANTERN_SIZE,
  lanternStrands,
  MAX_PARTICLES,
  MIN_PARTICLES,
  particleCount,
  readStoreSeason,
  SEASON_IDS,
  seasonAccent,
  seasonAccentCss,
  seasonAppearance,
  seasonScopeSelector,
  STILL_EFFECTS,
  STRAND_CLEARANCE,
  strandHeight,
  strandReach,
  toStoreSeason,
  type StoreSeason,
} from "@/domain/seasons";

/**
 * What the store does with the season that shows: the ink and the accent fitted to every template,
 * the accent's stylesheet and its scope, the effect's budget, a preview read back from the tab,
 * and the marks on <html>, where the inline script and the stage must agree on every page.
 */

function christmas(): StoreSeason {
  return toStoreSeason({ id: "christmas", season: DEFAULT_SEASONS.seasons.christmas, source: "scheduled" }, DEFAULT_APPEARANCE);
}

describe("the effect's ink", () => {
  it("keeps a tint that reads and walks a faint one along its hue until it does", () => {
    expect(effectInk("#2456d6", "#dfdedb")).toBe("#2456d6");
    const gold = effectInk("#f5c400", "#dfdedb");
    expect(gold).not.toBe("#f5c400");
    expect(contrastRatio(gold, "#dfdedb")).toBeGreaterThanOrEqual(3);
    const night = effectInk("#26251e", "#121212");
    expect(contrastRatio(night, "#121212")).toBeGreaterThanOrEqual(3);
  });

  it.each(APPEARANCE_TEMPLATES.map((template) => [template.id] as const))("reads at 3:1 for every shipped season on %s", (id) => {
    const appearance = getTemplate(id).appearance;
    for (const seasonId of SEASON_IDS) {
      const { ink } = toStoreSeason({ id: seasonId, season: DEFAULT_SEASONS.seasons[seasonId], source: "scheduled" }, appearance);
      expect(contrastRatio(ink, appearance.colors.stone)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("the season's accent", () => {
  it("names the same custom properties as the appearance", () => {
    for (const token of ACCENT_TOKENS) expect(ACCENT_VARIABLES[token]).toBe(COLOR_VARIABLES[token]);
  });

  it.each(APPEARANCE_TEMPLATES.map((template) => [template.id] as const))("keeps every pair at AA on %s, or steps aside", (id) => {
    const appearance = getTemplate(id).appearance;
    for (const seasonId of SEASON_IDS) {
      const color = DEFAULT_SEASONS.seasons[seasonId].accent.color;
      const seasonal = seasonAppearance(appearance, color);
      const accent = seasonAccent(appearance, color);
      expect(accent === null).toBe(seasonal === null);
      if (seasonal) expect(contrastChecks(seasonal).every((check) => check.passes)).toBe(true);
    }
  });

  it("scopes the saved season and a preview apart, and never reaches the admin", () => {
    expect(seasonScopeSelector("tet")).toBe(':root[data-season="tet"]:not([data-season-preview]):not([data-area="admin"])');
    expect(seasonScopeSelector("tet", true)).toBe(':root[data-season="tet"][data-season-preview]:not([data-area="admin"])');
    const accent = seasonAccent(DEFAULT_APPEARANCE, "#c8102e");
    expect(accent).not.toBeNull();
    if (!accent) return;
    const css = seasonAccentCss("tet", accent);
    expect(css.startsWith(`${seasonScopeSelector("tet")}{`)).toBe(true);
    expect(css).toContain(`--color-blueprint:${accent.colors.blueprint}`);
    expect(css).toMatch(/--scheme-accent:(dark|light)\}$/);
    expect(css).not.toMatch(/[<>]/);
  });

  it("is carried only when switched on", () => {
    expect(christmas().accent).toBeNull();
    const on = { ...DEFAULT_SEASONS.seasons.tet, accent: { enabled: true, color: "#c8102e" as const } };
    expect(toStoreSeason({ id: "tet", season: on, source: "forced" }, DEFAULT_APPEARANCE).accent).not.toBeNull();
  });
});

describe("the store's season", () => {
  it("lists its pages, ribbon and link", () => {
    const season = christmas();
    expect(season).toMatchObject({ id: "christmas", name: "Christmas", effect: "snow", intensity: "lively", source: "scheduled" });
    expect(season.pages).toEqual(["home", "shop", "product", "content", "account", "cart"]);
    expect(season.ribbon).toEqual({ text: "Order by 18 December for delivery before Christmas", link: { label: "Shop gifts", href: "/shop" } });
    const quiet = toStoreSeason({ id: "halloween", season: DEFAULT_SEASONS.seasons.halloween, source: "scheduled" }, DEFAULT_APPEARANCE);
    expect(quiet.ribbon).toBeNull();
  });

  it("reads a preview back from the tab only when every field checks out", () => {
    const season = christmas();
    expect(readStoreSeason(JSON.parse(JSON.stringify(season)))).toEqual(season);
    expect(readStoreSeason({ ...season, pages: ["home", "home", "cart"] })?.pages).toEqual(["home", "cart"]);
    const accent = seasonAccent(DEFAULT_APPEARANCE, "#c8102e");
    expect(readStoreSeason({ ...season, accent })?.accent).toEqual(accent);

    const refused: unknown[] = [
      null,
      "christmas",
      { ...season, id: "easter" },
      { ...season, effect: "fireworks" },
      { ...season, source: "server" },
      { ...season, ink: "red" },
      { ...season, pages: ["home", "everywhere"] },
      { ...season, ribbon: { text: "x".repeat(91), link: null } },
      { ...season, ribbon: { text: "Hello", link: { label: "Go", href: "javascript:alert(1)" } } },
      { ...season, ribbon: { text: "Hello", link: { label: "Go", href: "//evil.example" } } },
      { ...season, accent: { ...accent, colors: { ...accent?.colors, blueprint: "#fff;}body{display:none" } } },
      { ...season, accent: { ...accent, scheme: "dim" } },
    ];
    for (const value of refused) expect(readStoreSeason(value)).toBeNull();
  });
});

describe("the effect's budget", () => {
  it("bounds every moving effect, scales with the screen and counts nothing for none or lanterns", () => {
    for (const kind of EFFECT_KINDS) {
      for (const intensity of INTENSITIES) {
        for (const [width, height] of [[390, 844], [1440, 900], [3840, 2160]]) {
          const count = particleCount(kind, intensity, width, height);
          if (kind === "none" || kind === "lanterns") expect(count).toBe(0);
          else {
            expect(count).toBeGreaterThanOrEqual(MIN_PARTICLES);
            expect(count).toBeLessThanOrEqual(MAX_PARTICLES);
          }
        }
      }
    }
    expect(particleCount("snow", "lively", 390, 844)).toBeLessThan(particleCount("snow", "lively", 1440, 900));
    expect(particleCount("snow", "subtle", 1440, 900)).toBeLessThan(particleCount("snow", "festive", 1440, 900));
    expect(particleCount("snow", "festive", 0, 900)).toBe(0);
  });

  it("hangs lanterns in the page's margins only, never over its column", () => {
    // The Container's margin and width as globals.css sets them (--spacing-margin, --container-page).
    const insetAt = (width: number) => Math.min(64, Math.max(20, 0.2286 * 16 + 0.0419 * width)) + Math.max(0, (width - 1536) / 2);
    const lanterns = (intensity: (typeof INTENSITIES)[number], width: number) =>
      lanternStrands(intensity, width, insetAt(width)).reduce((sum, strand) => sum + strand.lanterns.length, 0);
    for (const width of [320, 390, 768, 1024, 1280, 1440, 1680, 1920, 2560]) {
      const inset = insetAt(width);
      for (const intensity of INTENSITIES) {
        const strands = lanternStrands(intensity, width, inset);
        expect(strands.length).toBeGreaterThanOrEqual(2);
        const spans = strands.map((strand) => {
          expect(strand.size).toBeGreaterThanOrEqual(LANTERN_SIZE.min);
          expect(strand.size).toBeLessThanOrEqual(LANTERN_SIZE.max);
          expect(strandHeight(strand)).toBeGreaterThan(strand.drop);
          const reach = strandReach(strand) + STRAND_CLEARANCE;
          return [strand.x - reach, strand.x + reach] as const;
        });
        for (const [from, to] of spans) {
          // Swung as far as it goes, inside the left margin or the right one, with room to spare.
          const inLeft = from >= -1e-9 && to <= inset + 1e-9;
          const inRight = from >= width - inset - 1e-9 && to <= width + 1e-9;
          expect(inLeft || inRight).toBe(true);
        }
        // No two strands sweep the same space.
        const sorted = [...spans].sort((a, b) => a[0] - b[0]);
        for (let index = 1; index < sorted.length; index++) expect(sorted[index][0]).toBeGreaterThanOrEqual(sorted[index - 1][1] - 1e-9);
      }
      expect(lanterns("subtle", width)).toBeLessThanOrEqual(lanterns("lively", width));
      expect(lanterns("lively", width)).toBeLessThanOrEqual(lanterns("festive", width));
    }
    // A phone's margin holds one strand a side, a wide screen's up to three; too narrow, none.
    expect(lanternStrands("festive", 390, 20)).toHaveLength(2);
    expect(lanternStrands("lively", 2560, insetAt(2560))).toHaveLength(6);
    expect(lanternStrands("festive", 1440, 8)).toEqual([]);
    expect(lanternStrands("festive", 0, 64)).toEqual([]);
    // A desktop's margin takes full-size lanterns, as many as the intensity asks for.
    expect(lanternStrands("festive", 1440, 64).map((strand) => [strand.size, strand.lanterns.length])).toEqual([
      [LANTERN_SIZE.max, 3],
      [LANTERN_SIZE.max, 3],
    ]);
  });

  it("caps the pixel ratio", () => {
    expect(effectPixelRatio(3)).toBe(EFFECT_DPR_CAP);
    expect(effectPixelRatio(1.5)).toBe(1.5);
    expect(effectPixelRatio(0)).toBe(1);
  });

  it("holds only the still effects when motion is reduced", () => {
    expect(STILL_EFFECTS).toEqual(["lanterns"]);
    expect(effectDraws("snow", false)).toBe(true);
    expect(effectDraws("snow", true)).toBe(false);
    expect(effectDraws("lanterns", true)).toBe(true);
    expect(effectDraws("none", false)).toBe(false);
  });
});

/** An element that keeps its attributes in a map, enough for the marks. */
function fakeRoot(initial: Record<string, string> = {}) {
  const attributes = new Map(Object.entries(initial));
  return {
    attributes,
    setAttribute: (name: string, value: string) => void attributes.set(name, value),
    removeAttribute: (name: string) => void attributes.delete(name),
    getAttribute: (name: string) => attributes.get(name) ?? null,
  };
}

interface Visit {
  pathname: string;
  stored?: string | null;
  storeReduced?: boolean;
  prefersReduced?: boolean;
}

/** Runs the inline script against a fake document and returns the attributes it left on <html>. */
function runScript(script: string, { pathname, stored = null, storeReduced = false, prefersReduced = false }: Visit) {
  const root = fakeRoot(storeReduced ? { "data-motion": "reduced" } : {});
  const run = new Function("document", "location", "localStorage", "matchMedia", script);
  run(
    { documentElement: root },
    { pathname },
    { getItem: (key: string) => (key === EFFECTS_STORAGE_KEY ? stored : null) },
    () => ({ matches: prefersReduced }),
  );
  root.attributes.delete("data-motion");
  return Object.fromEntries(root.attributes);
}

describe("the marks on <html>", () => {
  const lanterns = toStoreSeason({ id: "mid-autumn", season: DEFAULT_SEASONS.seasons["mid-autumn"], source: "scheduled" }, DEFAULT_APPEARANCE);
  const plain: StoreSeason = { ...christmas(), effect: "none", ribbon: null, pages: ["home", "product"] };
  const paths = ["/", "/shop", "/shop/headphones", "/collections/winter", "/search", "/products/sotto-one", "/about", "/policies/returns", "/account", "/account/orders/SOT-1", "/wishlist", "/cart", "/checkout", "/checkout/success", "/admin", "/admin/settings/seasons", "/dev/design", "/shopping", "/render/product"];

  it.each([
    ["christmas", christmas()],
    ["mid-autumn", lanterns],
    ["a season without effect or ribbon", plain],
  ] as const)("agree between the inline script and the stage for %s", (_, season) => {
    const script = seasonScript(season);
    for (const pathname of paths) {
      for (const motion of [{}, { prefersReduced: true }, { storeReduced: true }]) {
        const reduced = "prefersReduced" in motion || "storeReduced" in motion;
        const stage = fakeRoot();
        applySeasonMarks(stage as unknown as Element, seasonMarks(season, pathname, "store", reduced));
        expect(runScript(script, { pathname, ...motion }), `${pathname} ${JSON.stringify(motion)}`).toEqual(Object.fromEntries(stage.attributes));
      }
    }
  });

  it("show the ribbon, the effect and the season on a page the season covers", () => {
    expect(seasonMarks(christmas(), "/shop", "store", false)).toEqual({ season: "christmas", ribbon: true, effect: "snow", preview: false });
    expect(seasonMarks(christmas(), "/checkout", "store", false)).toBeNull();
    expect(seasonMarks(christmas(), "/shop", "store", true)).toEqual({ season: "christmas", ribbon: true, effect: null, preview: false });
    expect(seasonMarks({ ...christmas(), source: "preview" }, "/", "store", false)?.preview).toBe(true);
  });

  it("give checkout and the admin the effect only, and only when they were added", () => {
    const everywhere: StoreSeason = { ...christmas(), pages: [...christmas().pages, "checkout", "admin"] };
    expect(seasonMarks(everywhere, "/checkout", "focused", false)).toEqual({ season: null, ribbon: false, effect: "snow", preview: false });
    expect(seasonMarks(everywhere, "/admin", "focused", true)).toBeNull();
    expect(seasonMarks(christmas(), "/admin", "focused", false)).toBeNull();
  });

  it("take every mark off again", () => {
    const root = fakeRoot();
    applySeasonMarks(root as unknown as Element, { season: "tet", ribbon: true, effect: "blossoms", preview: true });
    expect(Object.fromEntries(root.attributes)).toEqual({
      "data-season": "tet",
      "data-season-ribbon": "",
      "data-season-effect": "blossoms",
      "data-season-preview": "",
    });
    applySeasonMarks(root as unknown as Element, null);
    expect(root.attributes.size).toBe(0);
  });

  it("carry the visitor's switch before the first paint, wherever they are", () => {
    expect(runScript(seasonScript(christmas()), { pathname: "/", stored: "off" })).toMatchObject({ "data-effects": "off" });
    expect(runScript(seasonScript(christmas()), { pathname: "/checkout", stored: "off" })).toEqual({ "data-effects": "off" });
    expect(runScript(seasonScript(christmas()), { pathname: "/", stored: null })).not.toHaveProperty("data-effects");
  });

  it("keep the script's data from closing its element", () => {
    expect(seasonScript(christmas())).not.toMatch(/<\/?script/i);
    expect(seasonScript(christmas())).toContain('"rules":[["admin",["/admin"]]');
  });
});
