import "server-only";

import { io } from "next/cache";
import { cookies } from "next/headers";

import { can } from "@/domain/access/can";
import { missingAbility } from "@/domain/access/messages";
import {
  DEFAULT_APPEARANCE,
  parseAppearance,
  sameAppearance,
  type Appearance,
  type BaseId,
  type Hex,
  type Mode,
} from "@/domain/appearance";
import type { Prisma } from "@/generated/prisma/client";
import { authorize, getCurrentStaff, getCurrentUser, requirePermission } from "@/lib/auth";
import { baseCookieOptions, COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import { contrastBlockMessage, contrastProblems } from "@/lib/validation/admin/appearance";
import { APPEARANCE_SETTING_KEY } from "@/server/appearance";
import type { StaffSession } from "@/types/access";
import { fail, ok, type ActionResult } from "@/types/action";

/**
 * The appearance settings of the admin: what is saved, its history, saving, restoring an earlier
 * version, and the draft a staff member previews on the store. The store reads the saved
 * appearance through its own cached read (src/server/appearance); everything here is request-time
 * and checks its own permission: `appearance.view` to read, `appearance.edit` to save, restore or
 * preview. Saving never lets a theme below WCAG AA contrast through: the editor blocks it, and this
 * service checks again, because the action is a public endpoint.
 *
 * Every save writes the setting and a revision in one transaction. The newest revisions are kept
 * (APPEARANCE_REVISION_LIMIT) so a save can be undone; older ones are dropped.
 *
 * A draft belongs to one account and is shown only to that account while it holds `appearance.edit`.
 * Nothing here deletes another account's draft: the access services do that inside their own
 * transactions when an account loses the permission, is disabled or is deleted.
 */

export const APPEARANCE_REVISION_LIMIT = 20;

export interface AppearanceRevisionRow {
  id: string;
  note: string;
  authorName: string | null;
  /** ISO 8601. */
  createdAt: string;
  template: BaseId;
  mode: Mode;
  ground: Hex;
  accent: Hex;
  /** The version the store shows now. */
  isCurrent: boolean;
}

export interface AdminAppearance {
  appearance: Appearance;
  /** ISO 8601, or null while the store still shows the shipped default. */
  updatedAt: string | null;
  updatedBy: string | null;
  revisions: AppearanceRevisionRow[];
  /** The draft this staff member last previewed on the store, unless it matches what is saved. Null without `appearance.edit`. */
  draft: Appearance | null;
  /** Why this staff member can only look ("Your role, Viewer, can't change the appearance."), or null when they can save. */
  readOnlyReason: string | null;
}

export interface SavedAppearance {
  revisionId: string;
}

type RevisionRecord = { id: string; note: string; authorName: string | null; createdAt: Date; value: unknown };

function toRevisionRow(record: RevisionRecord): AppearanceRevisionRow | null {
  const appearance = parseAppearance(record.value);
  if (!appearance) return null;
  return {
    id: record.id,
    note: record.note,
    authorName: record.authorName,
    createdAt: record.createdAt.toISOString(),
    template: appearance.template,
    mode: appearance.mode,
    ground: appearance.colors.stone,
    accent: appearance.colors.blueprint,
    isCurrent: false,
  };
}

/**
 * The saved appearance and its history, for the settings page (`appearance.view`). The caller's own
 * draft comes along only with `appearance.edit`: the store would not show it to anyone else, so a
 * draft left from before a role change is not offered to be resumed.
 */
export async function getAdminAppearance(): Promise<AdminAppearance> {
  const { user, access } = await requirePermission("appearance.view");
  await io();
  const canEdit = can(access, "appearance.edit");
  const [setting, records, draftRecord] = await Promise.all([
    db.storeSetting.findUnique({ where: { key: APPEARANCE_SETTING_KEY } }),
    db.appearanceRevision.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: APPEARANCE_REVISION_LIMIT,
      select: { id: true, note: true, authorName: true, createdAt: true, value: true },
    }),
    canEdit ? db.appearanceDraft.findUnique({ where: { userId: user.id }, select: { value: true } }) : null,
  ]);
  const appearance = (setting && parseAppearance(setting.value)) ?? DEFAULT_APPEARANCE;
  const draft = draftRecord ? parseAppearance(draftRecord.value) : null;
  const revisions = records.flatMap((record) => toRevisionRow(record) ?? []);
  const newest = records[0] ? parseAppearance(records[0].value) : null;
  if (revisions[0] && newest && sameAppearance(newest, appearance)) revisions[0].isCurrent = true;
  return {
    appearance,
    updatedAt: setting?.updatedAt.toISOString() ?? null,
    updatedBy: setting?.updatedBy ?? null,
    revisions,
    draft: draft && !sameAppearance(draft, appearance) ? draft : null,
    readOnlyReason: canEdit ? null : `Your role, ${access.roleName}, can't ${missingAbility(access, "appearance.edit")}.`,
  };
}

function authorName(staff: StaffSession): string {
  return `${staff.user.firstName} ${staff.user.lastName}`.trim();
}

/** Drop the revisions past the newest APPEARANCE_REVISION_LIMIT. */
async function pruneRevisions(): Promise<void> {
  const stale = await db.appearanceRevision.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: APPEARANCE_REVISION_LIMIT,
    select: { id: true },
  });
  if (stale.length === 0) return;
  await db.appearanceRevision.deleteMany({ where: { id: { in: stale.map((row) => row.id) } } });
}

/** The save itself, for a staff member already checked for `appearance.edit`. */
async function writeAppearance(staff: StaffSession, appearance: Appearance, note: string): Promise<ActionResult<SavedAppearance>> {
  const problems = contrastProblems(appearance);
  if (problems.length > 0) return fail("VALIDATION", contrastBlockMessage(problems.length), { contrast: problems });

  const author = authorName(staff);
  const authorId = staff.user.id;
  const value = appearance as Prisma.InputJsonObject;
  const [, revision] = await db.$transaction([
    db.storeSetting.upsert({
      where: { key: APPEARANCE_SETTING_KEY },
      create: { key: APPEARANCE_SETTING_KEY, value, updatedById: authorId, updatedBy: author },
      update: { value, updatedById: authorId, updatedBy: author },
    }),
    db.appearanceRevision.create({
      data: { value, note, authorId, authorName: author },
      select: { id: true },
    }),
  ]);
  await pruneRevisions();
  return ok({ revisionId: revision.id }, "Saved. The store shows the new appearance.");
}

/**
 * Save `appearance` as the store's look, with `note` saying what changed (`appearance.edit`).
 * Refused when a colour pair is below AA. The caller expires the cache tag (only a Server Action can).
 */
export async function saveAppearance(appearance: Appearance, note: string): Promise<ActionResult<SavedAppearance>> {
  const auth = await authorize("appearance.edit");
  if (!auth.ok) return auth;
  return writeAppearance(auth.data, appearance, note);
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/**
 * Make an earlier version the store's look again, as a new save (so it can be undone in turn).
 * `appearance.edit`, as saving.
 */
export async function restoreAppearanceRevision(revisionId: string): Promise<ActionResult<SavedAppearance>> {
  const auth = await authorize("appearance.edit");
  if (!auth.ok) return auth;
  const record = await db.appearanceRevision.findUnique({ where: { id: revisionId }, select: { value: true, createdAt: true } });
  const appearance = record ? parseAppearance(record.value) : null;
  if (!record || !appearance) return fail("NOT_FOUND", "This version no longer exists.");
  const result = await writeAppearance(auth.data, appearance, `Restored the version of ${DATE_FORMAT.format(record.createdAt)} UTC`);
  return result.ok ? ok(result.data, "Restored. The store shows that version again.") : result;
}

/** Keep `appearance` as the signed-in staff member's own preview draft (`appearance.edit`). */
export async function saveAppearanceDraft(appearance: Appearance): Promise<ActionResult> {
  const auth = await authorize("appearance.edit");
  if (!auth.ok) return auth;
  const userId = auth.data.user.id;
  const value = appearance as Prisma.InputJsonObject;
  await db.appearanceDraft.upsert({ where: { userId }, create: { userId, value }, update: { value } });
  return ok();
}

/**
 * Not exported: whoever deletes a draft decides whose it is. Here that is always the caller's own;
 * the access services delete another account's draft inside their transactions (access/cleanup.ts).
 */
async function deleteAppearanceDraft(userId: string): Promise<void> {
  await db.appearanceDraft.deleteMany({ where: { userId } });
}

/**
 * End the preview in this browser: always clear the preview cookie, and delete the caller's own
 * draft when someone is signed in. No permission: ending a preview only takes something away, and an
 * account that lost `appearance.edit` mid-preview must still be able to clear its browser. A Server
 * Action only (it writes a cookie).
 */
export async function endAppearancePreview(): Promise<void> {
  const user = await getCurrentUser();
  if (user) await deleteAppearanceDraft(user.id);
  (await cookies()).set(COOKIE_NAMES.appearancePreview, "", { ...baseCookieOptions(0), expires: new Date(0) });
}

/**
 * The draft to show on the store for the signed-in staff member who holds `appearance.edit` (and
 * may use the admin), only ever their own; null for anyone else (a customer, or staff who copied
 * the preview cookie, sees the saved look). Request-time: render under <Suspense>.
 */
export async function getAppearancePreview(): Promise<Appearance | null> {
  await io();
  const staff = await getCurrentStaff();
  if (!staff || staff.access.mustChangePassword || !can(staff.access, "appearance.edit")) return null;
  const draft = await db.appearanceDraft.findUnique({ where: { userId: staff.user.id }, select: { value: true } });
  return draft ? parseAppearance(draft.value) : null;
}
