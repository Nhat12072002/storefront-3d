/**
 * The seasons as they ship: names, the holiday each follows, and settings a store can use as they
 * are. Everything but Black Friday runs on its own each year; Black Friday is a sale, so it waits
 * until someone switches it on.
 */
import type { Hex } from "@/domain/appearance/color";

import type { EffectKind, PageGroup, Season, SeasonId, SeasonSettings } from "./schema";
import { SEASONS_VERSION } from "./schema";

export interface SeasonInfo {
  id: SeasonId;
  name: string;
  /** The holiday the window is measured from, in a phrase: "1st day of the 1st lunar month". */
  anchor: string;
  /** The effect it ships with, described. */
  description: string;
}

export const SEASON_INFO: Readonly<Record<SeasonId, SeasonInfo>> = {
  "black-friday": {
    id: "black-friday",
    name: "Black Friday",
    anchor: "The Friday after the fourth Thursday of November, through Cyber Monday",
    description: "Price tags drawn in hairline, falling slowly. Off until you switch it on.",
  },
  tet: {
    id: "tet",
    name: "Tết Nguyên Đán",
    anchor: "1st day of the 1st lunar month (Vietnam, UTC+7)",
    description: "Hoa mai petals in gold, drifting down; red and gold for the accent.",
  },
  "mid-autumn": {
    id: "mid-autumn",
    name: "Tết Trung Thu",
    anchor: "15th day of the 8th lunar month (Vietnam, UTC+7)",
    description: "Strands of paper lanterns drawn in line, swaying in the page's margins, clear of the words.",
  },
  christmas: {
    id: "christmas",
    name: "Christmas",
    anchor: "25 December",
    description: "Snow as drafting marks: six-spoked flakes and crosses, falling slowly.",
  },
  "new-year": {
    id: "new-year",
    name: "New Year",
    anchor: "1 January",
    description: "Confetti of short strokes and rings, falling and turning.",
  },
  valentine: {
    id: "valentine",
    name: "Valentine's Day",
    anchor: "14 February",
    description: "Outlined hearts rising slowly.",
  },
  halloween: {
    id: "halloween",
    name: "Halloween",
    anchor: "31 October",
    description: "Bats in a few strokes, flitting across.",
  },
};

export const EFFECT_LABELS: Readonly<Record<EffectKind, string>> = {
  blossoms: "Blossom petals",
  lanterns: "Lanterns",
  snow: "Snow",
  confetti: "Confetti",
  hearts: "Hearts",
  bats: "Bats",
  tags: "Price tags",
  none: "No effect",
};

const STORE_PAGES: Record<PageGroup, boolean> = {
  home: true,
  shop: true,
  product: true,
  content: true,
  account: true,
  cart: true,
  checkout: false,
  admin: false,
};

function season(
  overrides: Partial<Omit<Season, "ribbon" | "accent">> & {
    effect: EffectKind;
    tint: Hex;
    accent: Hex;
    ribbon: Season["ribbon"];
  },
): Season {
  const { accent, ...rest } = overrides;
  return {
    mode: "auto",
    leadDays: 7,
    lagDays: 0,
    intensity: "lively",
    pages: STORE_PAGES,
    ...rest,
    accent: { enabled: false, color: accent },
  };
}

export const DEFAULT_SEASONS: SeasonSettings = {
  version: SEASONS_VERSION,
  seasons: {
    "black-friday": season({
      mode: "off",
      leadDays: 0,
      lagDays: 3,
      effect: "tags",
      intensity: "subtle",
      tint: "#26251e",
      accent: "#d22d1e",
      ribbon: { enabled: true, text: "Black Friday to Monday: our lowest prices", linkLabel: "Shop the sale", href: "/shop" },
    }),
    tet: season({
      leadDays: 10,
      lagDays: 6,
      effect: "blossoms",
      tint: "#d99a00",
      accent: "#c8102e",
      ribbon: { enabled: true, text: "Chúc Mừng Năm Mới: gifts wrapped in red", linkLabel: "Shop gifts", href: "/shop" },
    }),
    "mid-autumn": season({
      leadDays: 10,
      lagDays: 1,
      effect: "lanterns",
      tint: "#d4561c",
      accent: "#c4561c",
      ribbon: { enabled: true, text: "Tết Trung Thu: listen in under the full moon", linkLabel: "Shop speakers", href: "/shop/speakers" },
    }),
    christmas: season({
      leadDays: 24,
      lagDays: 1,
      effect: "snow",
      tint: "#2456d6",
      accent: "#1f6f43",
      ribbon: { enabled: true, text: "Order by 18 December for delivery before Christmas", linkLabel: "Shop gifts", href: "/shop" },
    }),
    "new-year": season({
      leadDays: 1,
      lagDays: 1,
      effect: "confetti",
      tint: "#2456d6",
      accent: "#2456d6",
      ribbon: { enabled: true, text: "A new year of listening", linkLabel: "New arrivals", href: "/shop?sort=newest" },
    }),
    valentine: season({
      leadDays: 6,
      effect: "hearts",
      tint: "#c2185b",
      accent: "#c2185b",
      ribbon: { enabled: true, text: "For two: headphones and speakers to share", linkLabel: "Shop gifts", href: "/shop" },
    }),
    halloween: season({
      leadDays: 6,
      effect: "bats",
      tint: "#e46a00",
      accent: "#e46a00",
      ribbon: { enabled: false, text: "Sounds from the dark", linkLabel: "", href: "" },
    }),
  },
};
