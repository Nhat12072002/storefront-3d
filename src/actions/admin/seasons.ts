"use server";

import { updateTag } from "next/cache";

import { refused } from "@/actions/admin/refused";
import { authorize } from "@/lib/auth";
import { readSeasonsJson } from "@/lib/validation/admin/seasons";
import { saveSeasons } from "@/server/admin";
import { CacheTags } from "@/server/cache-tags";
import { fail, type ActionResult } from "@/types/action";

/*
 * Seasonal effects actions of the admin. Saving needs `seasons.edit`, checked before the input is
 * read (actions are public endpoints), and validates every season again with the schema: the
 * editor's checks are for the person, these are for the store.
 *
 * The store reads the seasons through cached entries tagged `CacheTags.seasons`
 * (src/server/seasons). Saving expires the tag, so the next request to any store page shows the
 * new schedule, ribbon and effect.
 */

/**
 * Save every season. A refusal lists the schema's complaints in `fieldErrors`, keyed by the
 * path inside the seasons ("tet.ribbon.text"), and the first few as sentences under `problems`.
 */
export async function saveSeasonsAction(seasonsJson: string): Promise<ActionResult> {
  const auth = await authorize("seasons.edit");
  if (!auth.ok) return refused(auth);
  const read = readSeasonsJson(seasonsJson);
  if (!read.ok) return fail("VALIDATION", read.message, { ...read.fieldErrors, problems: read.problems });
  const result = await saveSeasons(read.settings);
  if (result.ok) updateTag(CacheTags.seasons);
  return result;
}
