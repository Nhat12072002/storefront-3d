import "server-only";

import { io } from "next/cache";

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
import { Role } from "@/generated/prisma/enums";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { contrastBlockMessage, contrastProblems } from "@/lib/validation/admin/appearance";
import { APPEARANCE_SETTING_KEY } from "@/server/appearance";
import { fail, ok, type ActionResult } from "@/types/action";

/**
 * The appearance settings of the admin: what is saved, its history, saving, restoring an earlier
 * version, and the draft an administrator previews on the store. The store reads the saved
 * appearance through its own cached read (src/server/appearance); everything here is request-time
 * and checks the admin itself. Saving never lets a theme below WCAG AA contrast through: the editor
 * blocks it, and this service checks again, because the action is a public endpoint.
 *
 * Every save writes the setting and a revision in one transaction. The newest revisions are kept
 * (APPEARANCE_REVISION_LIMIT) so a save can be undone; older ones are dropped.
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
  /** The draft this administrator last previewed on the store, unless it matches what is saved. */
  draft: Appearance | null;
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

/** The saved appearance and its history, for the settings page. */
export async function getAdminAppearance(): Promise<AdminAppearance> {
  const admin = await requireAdmin();
  await io();
  const [setting, records, draftRecord] = await Promise.all([
    db.storeSetting.findUnique({ where: { key: APPEARANCE_SETTING_KEY } }),
    db.appearanceRevision.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: APPEARANCE_REVISION_LIMIT,
      select: { id: true, note: true, authorName: true, createdAt: true, value: true },
    }),
    db.appearanceDraft.findUnique({ where: { userId: admin.id }, select: { value: true } }),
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
  };
}

function adminName(admin: { firstName: string; lastName: string }): string {
  return `${admin.firstName} ${admin.lastName}`.trim();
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

/**
 * Save `appearance` as the store's look, with `note` saying what changed. Refused when a colour
 * pair is below AA. The caller expires the cache tag (only a Server Action can).
 */
export async function saveAppearance(appearance: Appearance, note: string): Promise<ActionResult<SavedAppearance>> {
  const admin = await requireAdmin();
  const problems = contrastProblems(appearance);
  if (problems.length > 0) return fail("VALIDATION", contrastBlockMessage(problems.length), { contrast: problems });

  const author = adminName(admin);
  const value = appearance as Prisma.InputJsonObject;
  const [, revision] = await db.$transaction([
    db.storeSetting.upsert({
      where: { key: APPEARANCE_SETTING_KEY },
      create: { key: APPEARANCE_SETTING_KEY, value, updatedById: admin.id, updatedBy: author },
      update: { value, updatedById: admin.id, updatedBy: author },
    }),
    db.appearanceRevision.create({
      data: { value, note, authorId: admin.id, authorName: author },
      select: { id: true },
    }),
  ]);
  await pruneRevisions();
  return ok({ revisionId: revision.id }, "Saved. The store shows the new appearance.");
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** Make an earlier version the store's look again, as a new save (so it can be undone in turn). */
export async function restoreAppearanceRevision(revisionId: string): Promise<ActionResult<SavedAppearance>> {
  await requireAdmin();
  const record = await db.appearanceRevision.findUnique({ where: { id: revisionId }, select: { value: true, createdAt: true } });
  const appearance = record ? parseAppearance(record.value) : null;
  if (!record || !appearance) return fail("NOT_FOUND", "This version no longer exists.");
  const result = await saveAppearance(appearance, `Restored the version of ${DATE_FORMAT.format(record.createdAt)} UTC`);
  return result.ok ? ok(result.data, "Restored. The store shows that version again.") : result;
}

/** Keep `appearance` as the signed-in administrator's preview draft. */
export async function saveAppearanceDraft(appearance: Appearance): Promise<void> {
  const admin = await requireAdmin();
  const value = appearance as Prisma.InputJsonObject;
  await db.appearanceDraft.upsert({ where: { userId: admin.id }, create: { userId: admin.id, value }, update: { value } });
}

export async function deleteAppearanceDraft(userId: string): Promise<void> {
  await db.appearanceDraft.deleteMany({ where: { userId } });
}

/**
 * The draft to show on the store for the signed-in administrator, or null for anyone else (a
 * customer who copied the preview cookie sees the saved look). Request-time: render under <Suspense>.
 */
export async function getAppearancePreview(): Promise<Appearance | null> {
  await io();
  const user = await getCurrentUser();
  if (!user || user.role !== Role.ADMIN) return null;
  const draft = await db.appearanceDraft.findUnique({ where: { userId: user.id }, select: { value: true } });
  return draft ? parseAppearance(draft.value) : null;
}
