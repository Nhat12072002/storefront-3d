import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { DEFAULT_APPEARANCE, parseAppearance, type Appearance } from "@/domain/appearance";
import { db } from "@/lib/db";
import { CacheTags } from "@/server/cache-tags";

/**
 * The store's appearance as visitors see it. The same for everyone, so it is a cached read: the root
 * layout awaits it and the result is part of every page's static shell. Saving in the admin expires
 * `CacheTags.appearance` (src/actions/admin/appearance.ts), and the next request renders the new one.
 */

/** StoreSetting key of the saved appearance. */
export const APPEARANCE_SETTING_KEY = "appearance";

/**
 * The saved appearance, or the default one when nothing was saved. A row that no longer fits the
 * schema, or a database that cannot be read (a build before `prisma migrate deploy`), falls back
 * to the default too, logged and cached briefly so the store recovers on its own.
 */
export async function getStoreAppearance(): Promise<Appearance> {
  "use cache";
  cacheTag(CacheTags.appearance);
  try {
    const row = await db.storeSetting.findUnique({ where: { key: APPEARANCE_SETTING_KEY }, select: { value: true } });
    const appearance = row ? parseAppearance(row.value) : DEFAULT_APPEARANCE;
    if (!appearance) console.error("[appearance] the saved appearance does not fit the schema; showing the default");
    cacheLife("max");
    return appearance ?? DEFAULT_APPEARANCE;
  } catch (error) {
    console.error("[appearance] the saved appearance could not be read; showing the default", error);
    cacheLife("minutes");
    return DEFAULT_APPEARANCE;
  }
}
