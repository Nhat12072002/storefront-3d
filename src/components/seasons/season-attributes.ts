/**
 * How a season reaches the page: attributes on <html>, read by CSS and by the effect layer.
 *
 * - `data-season="tet"`: the season shows on this store page. The accent's selector needs it
 *   (src/domain/seasons/accent.ts), so the accent never leaks into a page left out. Checkout and
 *   the admin never get it: they take the effect at most.
 * - `data-season-ribbon`: the season has a ribbon, which replaces the announcement bar's promises.
 * - `data-season-effect="blossoms"`: an effect draws here, so the visitor's switch shows. Not set
 *   when nothing would draw (a falling effect while motion is reduced).
 * - `data-season-preview`: the season is an administrator's preview (season-preview.ts); the
 *   saved season's accent steps aside for the preview's.
 * - `data-effects="off"`: the visitor switched effects off (kept in localStorage).
 *
 * seasonScript sets them while the store's HTML is parsed, before the first paint, so the bar
 * never changes under the reader and the accent never flashes. The stage (season-stage.tsx) works
 * them out again with seasonMarks on every navigation and clears them when its layout is hidden.
 */
import { MOTION_ATTRIBUTE, REDUCED_MOTION_QUERY } from "@/components/motion/tokens";
import { effectDraws, STILL_EFFECTS } from "@/domain/seasons/effects";
import type { EffectKind, SeasonId } from "@/domain/seasons/kinds";
import { PAGE_GROUP_RULES, showsOnPath } from "@/domain/seasons/pages";
import type { StoreSeason } from "@/domain/seasons/store-season";

export const SEASON_ATTRIBUTE = "data-season";
export const SEASON_RIBBON_ATTRIBUTE = "data-season-ribbon";
export const SEASON_EFFECT_ATTRIBUTE = "data-season-effect";
export const SEASON_PREVIEW_ATTRIBUTE = "data-season-preview";
export const EFFECTS_ATTRIBUTE = "data-effects";

/** localStorage key of the visitor's switch: "off" while effects are off. */
export const EFFECTS_STORAGE_KEY = "sotto:seasonal-effects";

/** The store's layout marks the season; checkout and the admin show its effect only. */
export type SeasonScope = "store" | "focused";

export interface SeasonMarks {
  season: SeasonId | null;
  ribbon: boolean;
  effect: EffectKind | null;
  preview: boolean;
}

type MarkedSeason = Pick<StoreSeason, "id" | "source" | "pages" | "ribbon" | "effect">;

/** What `season` marks on the page at `pathname`, or null when it does not show there. */
export function seasonMarks(season: MarkedSeason, pathname: string, scope: SeasonScope, reducedMotion: boolean): SeasonMarks | null {
  if (!showsOnPath(season.pages, pathname)) return null;
  const effect = effectDraws(season.effect, reducedMotion) ? season.effect : null;
  if (scope === "focused") return effect ? { season: null, ribbon: false, effect, preview: false } : null;
  return { season: season.id, ribbon: season.ribbon !== null, effect, preview: season.source === "preview" };
}

function setAttribute(root: Element, name: string, value: string | null) {
  if (value === null) root.removeAttribute(name);
  else root.setAttribute(name, value);
}

/** Puts `marks` on `root`, or takes them all off for null. */
export function applySeasonMarks(root: Element, marks: SeasonMarks | null) {
  setAttribute(root, SEASON_ATTRIBUTE, marks?.season ?? null);
  setAttribute(root, SEASON_RIBBON_ATTRIBUTE, marks?.ribbon ? "" : null);
  setAttribute(root, SEASON_EFFECT_ATTRIBUTE, marks?.effect ?? null);
  setAttribute(root, SEASON_PREVIEW_ATTRIBUTE, marks?.preview ? "" : null);
}

/** JSON inside a <script>: "<" escaped so no value can close the element. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/**
 * The store's inline script for `season`: seasonMarks for the store, written for the HTML parser.
 * It finds the page's group with the same table as pageGroupFor (PAGE_GROUP_RULES) and asks the
 * same questions about motion as useReducedMotion: the visitor's setting, or `data-motion` on
 * <html> when the store reduces effects for everyone.
 */
export function seasonScript(season: MarkedSeason): string {
  const data = scriptJson({
    id: season.id,
    pages: season.pages,
    ribbon: season.ribbon !== null,
    effect: season.effect,
    still: STILL_EFFECTS,
    rules: PAGE_GROUP_RULES,
  });
  return (
    `(function(){var s=${data},d=document.documentElement,p=location.pathname,g=p==="/"?"home":null;` +
    `try{if(localStorage.getItem("${EFFECTS_STORAGE_KEY}")==="off")d.setAttribute("${EFFECTS_ATTRIBUTE}","off")}catch(e){}` +
    `for(var i=0;!g&&i<s.rules.length;i++)for(var j=0;j<s.rules[i][1].length;j++){var x=s.rules[i][1][j];if(p===x||p.indexOf(x+"/")===0){g=s.rules[i][0];break}}` +
    `if(!g||s.pages.indexOf(g)<0)return;d.setAttribute("${SEASON_ATTRIBUTE}",s.id);` +
    `if(s.ribbon)d.setAttribute("${SEASON_RIBBON_ATTRIBUTE}","");` +
    `var r=d.getAttribute("${MOTION_ATTRIBUTE}")==="reduced";try{r=r||matchMedia("${REDUCED_MOTION_QUERY}").matches}catch(e){}` +
    `if(s.effect!=="none"&&(!r||s.still.indexOf(s.effect)>=0))d.setAttribute("${SEASON_EFFECT_ATTRIBUTE}",s.effect)})();`
  );
}
