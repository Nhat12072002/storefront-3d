import "server-only";

import { io } from "next/cache";

import { can } from "@/domain/access/can";
import { missingAbility } from "@/domain/access/messages";
import { DEFAULT_APPEARANCE, parseAppearance, type Appearance } from "@/domain/appearance";
import { DEFAULT_SEASONS, parseSeasonSettings, type SeasonSettings } from "@/domain/seasons";
import type { Prisma } from "@/generated/prisma/client";
import { authorize, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { APPEARANCE_SETTING_KEY } from "@/server/appearance";
import { SEASONS_SETTING_KEY } from "@/server/seasons";
import { ok, type ActionResult } from "@/types/action";

/**
 * The seasonal effects of the admin: what is saved and saving it. The store reads the settings
 * through its own cached read (src/server/seasons); everything here is request-time and checks its
 * own permission: `seasons.view` to read, `seasons.edit` to save. The settings are one validated
 * JSON document (StoreSetting "seasons"), so saving replaces it whole: the editor always sends every
 * season.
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
  /** Why this staff member can only look ("Your role, Viewer, can't change the seasons."), or null when they can save. */
  readOnlyReason: string | null;
}

/** The saved seasons, for the settings page (`seasons.view`). */
export async function getAdminSeasons(): Promise<AdminSeasons> {
  const { access } = await requirePermission("seasons.view");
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
    readOnlyReason: can(access, "seasons.edit") ? null : `Your role, ${access.roleName}, can't ${missingAbility(access, "seasons.edit")}.`,
  };
}

/** Save `settings` as the store's seasons (`seasons.edit`). The caller validates and expires the cache tag. */
export async function saveSeasons(settings: SeasonSettings): Promise<ActionResult> {
  const auth = await authorize("seasons.edit");
  if (!auth.ok) return auth;
  const { user } = auth.data;
  const author = `${user.firstName} ${user.lastName}`.trim();
  const value = settings as Prisma.InputJsonObject;
  await db.storeSetting.upsert({
    where: { key: SEASONS_SETTING_KEY },
    create: { key: SEASONS_SETTING_KEY, value, updatedById: user.id, updatedBy: author },
    update: { value, updatedById: user.id, updatedBy: author },
  });
  return ok(undefined, "Saved. The store follows the new seasons.");
}
