"use server";

import { refresh, updateTag } from "next/cache";
import { cookies } from "next/headers";

import { requireAdmin } from "@/lib/auth";
import { baseCookieOptions, COOKIE_MAX_AGE, COOKIE_NAMES } from "@/lib/cookies";
import { appearanceNoteSchema, appearanceRevisionIdSchema, readAppearanceJson } from "@/lib/validation/admin/appearance";
import {
  deleteAppearanceDraft,
  restoreAppearanceRevision,
  saveAppearance,
  saveAppearanceDraft,
  type SavedAppearance,
} from "@/server/admin";
import { CacheTags } from "@/server/cache-tags";
import { fail, ok, type ActionResult } from "@/types/action";

/*
 * Appearance actions of the admin. Each one checks the admin before it reads its input (actions are
 * public endpoints) and validates the whole appearance again with the schema: the editor's checks
 * are for the person, these are for the store.
 *
 * The store reads the saved appearance through one cached entry tagged `CacheTags.appearance`
 * (src/server/appearance). Saving or restoring expires that tag, so the next request to any store
 * page renders the new look and the admin page re-renders with the new history.
 *
 * A preview keeps the editor's tokens as this administrator's draft and marks the browser with a
 * short-lived cookie; the store's layout shows the draft only to the administrator who owns it.
 */

/** The editor posts the appearance as JSON, with a note on what changed. */
export interface SaveAppearanceInput {
  appearance: string;
  note: string;
}

/**
 * A refusal lists its problems in `fieldErrors`: `contrast` holds one line per pair below AA,
 * `tokens` the schema's complaints ("type.steps.body.max: …").
 */
export type AppearanceActionResult = ActionResult<SavedAppearance>;

async function endPreview(userId: string): Promise<void> {
  await deleteAppearanceDraft(userId);
  (await cookies()).set(COOKIE_NAMES.appearancePreview, "", { ...baseCookieOptions(0), expires: new Date(0) });
}

/** Save the editor's appearance as the store's look; it also ends a running preview. */
export async function saveAppearanceAction(input: SaveAppearanceInput): Promise<AppearanceActionResult> {
  const admin = await requireAdmin();
  const read = readAppearanceJson(input?.appearance ?? null);
  if (!read.ok) return fail("VALIDATION", read.message, { tokens: read.problems });
  const note = appearanceNoteSchema.safeParse(input?.note ?? "");
  if (!note.success) return fail("VALIDATION", note.error.issues[0]?.message ?? "Check the note.");

  const result = await saveAppearance(read.appearance, note.data || "Saved from the editor");
  if (!result.ok) return result;
  await endPreview(admin.id);
  updateTag(CacheTags.appearance);
  return result;
}

/** Make an earlier version the store's look again (undo is restoring the version before the newest). */
export async function restoreAppearanceRevisionAction(revisionId: string): Promise<AppearanceActionResult> {
  const admin = await requireAdmin();
  const id = appearanceRevisionIdSchema.safeParse(revisionId);
  if (!id.success) return fail("NOT_FOUND", "This version no longer exists.");

  const result = await restoreAppearanceRevision(id.data);
  if (!result.ok) return result;
  await endPreview(admin.id);
  updateTag(CacheTags.appearance);
  return result;
}

/**
 * Keep the editor's appearance as this administrator's draft and mark the browser for the preview;
 * the editor then opens the store. Contrast problems do not stop a preview: seeing them on the real
 * pages is part of fixing them.
 */
export async function startAppearancePreviewAction(appearanceJson: string): Promise<ActionResult> {
  await requireAdmin();
  const read = readAppearanceJson(appearanceJson);
  if (!read.ok) return fail("VALIDATION", read.message, { tokens: read.problems });

  await saveAppearanceDraft(read.appearance);
  (await cookies()).set(COOKIE_NAMES.appearancePreview, "1", baseCookieOptions(COOKIE_MAX_AGE.appearancePreview));
  return ok();
}

/** End the preview and drop the draft: the page re-renders with the saved look. */
export async function endAppearancePreviewAction(): Promise<ActionResult> {
  const admin = await requireAdmin();
  await endPreview(admin.id);
  refresh();
  return ok(undefined, "Preview ended. The store shows the saved appearance.");
}
