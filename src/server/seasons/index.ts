import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import {
  DEFAULT_SEASONS,
  parseSeasonSettings,
  resolveSeason,
  storeDate,
  toStoreSeason,
  type SeasonSettings,
  type StoreSeason,
} from "@/domain/seasons";
import { db } from "@/lib/db";
import { getStoreAppearance } from "@/server/appearance";
import { CacheTags } from "@/server/cache-tags";

/**
 * The seasonal effects as the store sees them. Both reads are cached and tagged
 * `CacheTags.seasons`, which saving in the admin expires (src/actions/admin/seasons.ts), so the
 * ribbon and the season's script stay in every page's static shell.
 *
 * Which season is on depends on the date, so `getStoreSeason` is cached for hours, not forever: a
 * season starts within an hour of midnight in Vietnam (the store pages already revalidate hourly),
 * and a save shows at once. Its result also depends on the appearance (the ink and the accent are
 * fitted to it), so saving an appearance expires it too.
 */

/** StoreSetting key of the seasonal effects. */
export const SEASONS_SETTING_KEY = "seasons";

/** The saved settings, or the shipped ones when nothing was saved or the row cannot be read. */
export async function getSeasonSettings(): Promise<SeasonSettings> {
  "use cache";
  cacheTag(CacheTags.seasons);
  try {
    const row = await db.storeSetting.findUnique({ where: { key: SEASONS_SETTING_KEY }, select: { value: true } });
    const settings = row ? parseSeasonSettings(row.value) : DEFAULT_SEASONS;
    if (!settings) console.error("[seasons] the saved seasons do not fit the schema; using the shipped ones");
    cacheLife("max");
    return settings ?? DEFAULT_SEASONS;
  } catch (error) {
    console.error("[seasons] the saved seasons could not be read; using the shipped ones", error);
    cacheLife("minutes");
    return DEFAULT_SEASONS;
  }
}

/** The season the store shows today (in Vietnam), fitted to the saved appearance, or null. */
export async function getStoreSeason(): Promise<StoreSeason | null> {
  "use cache";
  cacheTag(CacheTags.seasons, CacheTags.appearance);
  cacheLife("hours");
  const [settings, appearance] = await Promise.all([getSeasonSettings(), getStoreAppearance()]);
  const active = resolveSeason(settings, storeDate(new Date()));
  return active ? toStoreSeason(active, appearance) : null;
}
