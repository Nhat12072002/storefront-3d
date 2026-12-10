import { seasonAccentCss } from "@/domain/seasons/accent";
import type { StoreSeason } from "@/domain/seasons/store-season";

import { seasonScript } from "./season-attributes";

/**
 * The saved season's inline script and accent, first in the store's shell: the script marks
 * <html> before the announcement bar is parsed (season-attributes.ts), and the accent's rule
 * applies only while those marks say the season shows. Both are part of the cached shell.
 */
export function SeasonScript({ season }: { season: StoreSeason }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: seasonScript(season) }} />
      {season.accent ? <style id="season-accent" dangerouslySetInnerHTML={{ __html: seasonAccentCss(season.id, season.accent) }} /> : null}
    </>
  );
}
