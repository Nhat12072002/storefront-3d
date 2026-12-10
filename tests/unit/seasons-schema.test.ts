import { describe, expect, it } from "vitest";

import {
  DEFAULT_SEASONS,
  isSafeHref,
  OPT_IN_PAGE_GROUPS,
  PAGE_GROUP_RULES,
  pageGroupFor,
  PAGE_GROUPS,
  parseSeasonSettings,
  SEASON_IDS,
  SEASON_INFO,
  seasonSchema,
  seasonsSchema,
  showsOnPath,
  type Season,
  type SeasonSettings,
} from "@/domain/seasons";

function season(change: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...structuredClone(DEFAULT_SEASONS.seasons.christmas), ...change };
}

function issues(value: unknown): string[] {
  const result = seasonSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
}

describe("the shipped seasons", () => {
  it("are valid and complete", () => {
    expect(seasonsSchema.safeParse(DEFAULT_SEASONS).success).toBe(true);
    expect(Object.keys(DEFAULT_SEASONS.seasons)).toEqual([...SEASON_IDS]);
    expect(Object.keys(SEASON_INFO).sort()).toEqual([...SEASON_IDS].sort());
  });

  it("keep checkout and the admin out unless chosen", () => {
    for (const id of SEASON_IDS) {
      for (const group of OPT_IN_PAGE_GROUPS) expect(DEFAULT_SEASONS.seasons[id].pages[group]).toBe(false);
    }
  });

  it("run on their own, except the Black Friday sale", () => {
    const modes = Object.fromEntries(SEASON_IDS.map((id) => [id, DEFAULT_SEASONS.seasons[id].mode]));
    expect(modes).toEqual({ "black-friday": "off", tet: "auto", "mid-autumn": "auto", christmas: "auto", "new-year": "auto", valentine: "auto", halloween: "auto" });
  });
});

describe("a season", () => {
  it("normalises colours and refuses other notations", () => {
    expect(seasonSchema.parse(season({ tint: " #C8102E " })).tint).toBe("#c8102e");
    expect(issues(season({ tint: "#c81" }))).toEqual(["tint: Use a six-digit hex colour, such as #c8102e."]);
    expect(issues(season({ accent: { enabled: true, color: "red" } }))).toHaveLength(1);
  });

  it("keeps the schedule within its limits", () => {
    expect(issues(season({ leadDays: 46 }))).toHaveLength(1);
    expect(issues(season({ lagDays: -1 }))).toHaveLength(1);
    expect(issues(season({ leadDays: 2.5 }))).toHaveLength(1);
    expect(issues(season({ mode: "sometimes" }))).toHaveLength(1);
    expect(issues(season({ leadDays: 45, lagDays: 20 }))).toEqual([]);
  });

  it("refuses unknown keys and missing page groups", () => {
    expect(issues(season({ sparkle: true }))).toHaveLength(1);
    const pages: Partial<Season["pages"]> = { ...DEFAULT_SEASONS.seasons.christmas.pages };
    delete pages.checkout;
    expect(issues(season({ pages }))).toEqual(["pages.checkout: Invalid input: expected boolean, received undefined"]);
  });
});

describe("the ribbon", () => {
  const ribbon = (change: Partial<Season["ribbon"]>) => season({ ribbon: { ...DEFAULT_SEASONS.seasons.christmas.ribbon, ...change } });

  it("needs words when it is on", () => {
    expect(issues(ribbon({ enabled: true, text: "  " }))).toEqual(["ribbon.text: Write the ribbon's text, or switch the ribbon off."]);
    expect(issues(ribbon({ enabled: false, text: "" }))).toEqual([]);
  });

  it("needs a link's words and its address together", () => {
    expect(issues(ribbon({ linkLabel: "Shop gifts", href: "" }))).toEqual(["ribbon.href: A link needs both its words and where it goes."]);
    expect(issues(ribbon({ linkLabel: "", href: "/shop" }))).toEqual(["ribbon.linkLabel: A link needs both its words and where it goes."]);
    expect(issues(ribbon({ linkLabel: "", href: "" }))).toEqual([]);
  });

  it("keeps its text short", () => {
    expect(issues(ribbon({ text: "x".repeat(91) }))).toEqual(["ribbon.text: Keep the ribbon under 90 characters."]);
    expect(issues(ribbon({ linkLabel: "x".repeat(29) }))).toEqual(["ribbon.linkLabel: Keep the link under 28 characters."]);
  });

  it.each([
    ["/shop", true],
    ["/shop/speakers?sort=newest#top", true],
    ["https://example.com/gifts", true],
    ["//evil.example", false],
    ["/\\evil.example", false],
    ["http://example.com", false],
    ["javascript:alert(1)", false],
    ["data:text/html,hi", false],
    ["/shop gifts", false],
    ['/shop"onmouseover=x', false],
    ["shop", false],
  ])("treats %s as a safe link: %s", (href, safe) => {
    expect(isSafeHref(href)).toBe(safe);
    expect(issues(ribbon({ linkLabel: "Go", href })).length === 0).toBe(safe);
  });
});

describe("the settings document", () => {
  it("needs every season and the current version", () => {
    const seasons: Partial<SeasonSettings["seasons"]> = structuredClone(DEFAULT_SEASONS.seasons);
    delete seasons.halloween;
    expect(parseSeasonSettings({ version: 1, seasons })).toBeNull();
    expect(parseSeasonSettings({ ...DEFAULT_SEASONS, version: 2 })).toBeNull();
    expect(parseSeasonSettings(null)).toBeNull();
    expect(parseSeasonSettings(structuredClone(DEFAULT_SEASONS))).toEqual(DEFAULT_SEASONS);
  });
});

describe("page groups", () => {
  it.each([
    ["/", "home"],
    ["/shop", "shop"],
    ["/shop/headphones", "shop"],
    ["/collections/travel-light", "shop"],
    ["/search", "shop"],
    ["/products/sotto-one", "product"],
    ["/about", "content"],
    ["/policies/returns", "content"],
    ["/track-order", "content"],
    ["/account/orders/1001", "account"],
    ["/wishlist", "account"],
    ["/cart", "cart"],
    ["/checkout", "checkout"],
    ["/checkout/success", "checkout"],
    ["/admin/settings/seasons", "admin"],
    ["/shopping", null],
    ["/dev/design", null],
    ["/render/product", null],
  ])("puts %s in %s", (path, group) => {
    expect(pageGroupFor(path)).toBe(group);
  });

  it("gives every group but the home page a rule", () => {
    expect(new Set(["home", ...PAGE_GROUP_RULES.map(([group]) => group)])).toEqual(new Set(PAGE_GROUPS));
  });

  it("follows the season's choices", () => {
    const pages = PAGE_GROUPS.filter((group) => DEFAULT_SEASONS.seasons.christmas.pages[group]);
    expect(showsOnPath(pages, "/")).toBe(true);
    expect(showsOnPath(pages, "/products/sotto-one")).toBe(true);
    expect(showsOnPath(pages, "/checkout")).toBe(false);
    expect(showsOnPath([...pages, "checkout"], "/checkout")).toBe(true);
    expect(showsOnPath(pages, "/dev/design")).toBe(false);
  });
});
