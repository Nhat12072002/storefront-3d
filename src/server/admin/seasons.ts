import "server-only";

import { io } from "next/cache";

import { DEFAULT_APPEARANCE, parseAppearance, type Appearance } from "@/domain/appearance";
import { DEFAULT_SEASONS, parseSeasonSettings, type SeasonSettings } from "@/domain/seasons";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { APPEARANCE_SETTING_KEY } from "@/server/appearance";
import { SEASONS_SETTING_KEY } from "@/server/seasons";
import { ok, type ActionResult } from "@/types/action";

/**
 * The seasonal effects of the admin: what is saved and saving it. The store reads the settings
 * through its own cached read (src/server/seasons); everything here is request-time and checks the
 * admin itself. The settings are one validated JSON document (StoreSetting "seasons"), so saving
 * replaces it whole: the editor always sends every season.
 */

export interface AdminSeasons {
  settings: SeasonSettings;
  /** The store's saved appearance: the editor fits each season's ink and accent to it. */
  appearance: Appearance;
  /** ISO 8601, or null while the store still runs the shipped seasons. */
  updatedAt: string | null;
  updatedBy: string | null;
  /** Now, as ISO 8601: the editor shows what is on today and plans the year from it. */
  now: string;
}

export async function getAdminSeasons(): Promise<AdminSeasons> {
  await requireAdmin();
  await io();
  const [setting, appearanceRow] = await Promise.all([
    db.storeSetting.findUnique({ where: { key: SEASONS_SETTING_KEY } }),
    db.storeSetting.findUnique({ where: { key: APPEARANCE_SETTING_KEY }, select: { value: true } }),
  ]);
  return {
    settings: (setting && parseSeasonSettings(setting.value)) ?? DEFAULT_SEASONS,
    appearance: (appearanceRow && parseAppearance(appearanceRow.value)) ?? DEFAULT_APPEARANCE,
    updatedAt: setting?.updatedAt.toISOString() ?? null,
    updatedBy: setting?.updatedBy ?? null,
    now: new Date().toISOString(),
  };
}

/** Save `settings` as the store's seasons. The caller validates and expires the cache tag. */
export async function saveSeasons(settings: SeasonSettings): Promise<ActionResult> {
  const admin = await requireAdmin();
  const author = `${admin.firstName} ${admin.lastName}`.trim();
  const value = settings as Prisma.InputJsonObject;
  await db.storeSetting.upsert({
    where: { key: SEASONS_SETTING_KEY },
    create: { key: SEASONS_SETTING_KEY, value, updatedById: admin.id, updatedBy: author },
    update: { value, updatedById: admin.id, updatedBy: author },
  });
  return ok(undefined, "Saved. The store follows the new seasons.");
}
