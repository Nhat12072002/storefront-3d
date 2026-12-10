/**
 * The admin's appearance settings: the save form, the theme file (export and import) and revision
 * ids. Pure, so the editor, the actions, the export route and the services read them one way.
 *
 * The theme file is the appearance in an envelope that names its format, so a file from elsewhere
 * is refused with a sentence instead of a stack of schema errors:
 *
 *   { "format": "sotto-appearance", "version": 1, "name": "Dark studio", "exportedAt": "…", "appearance": { … } }
 */
import { z } from "zod";

import { STORE } from "@/config/store";
import {
  APPEARANCE_VERSION,
  appearanceSchema,
  contrastChecks,
  describeCheck,
  formatRatio,
  type Appearance,
} from "@/domain/appearance";
import { isValidEntityId } from "@/lib/validation/review";

export const APPEARANCE_FILE_FORMAT = "sotto-appearance";
/** A theme file is a few kilobytes; anything far larger is not one. */
export const MAX_APPEARANCE_FILE_BYTES = 64 * 1024;
export const APPEARANCE_NOTE_MAX_LENGTH = 120;
const FILE_NAME_MAX_LENGTH = 80;

/** Field names of the save and import forms. */
export const APPEARANCE_FIELDS = {
  appearance: "appearance",
  note: "note",
  file: "file",
} as const;

export const appearanceFileSchema = z.strictObject({
  format: z.literal(APPEARANCE_FILE_FORMAT),
  version: z.literal(APPEARANCE_VERSION),
  name: z.string().trim().max(FILE_NAME_MAX_LENGTH).optional(),
  exportedAt: z.string().max(40).optional(),
  appearance: appearanceSchema,
});
export type AppearanceFile = z.output<typeof appearanceFileSchema>;

export function toAppearanceFile(appearance: Appearance, name: string, exportedAt: Date): AppearanceFile {
  return { format: APPEARANCE_FILE_FORMAT, version: APPEARANCE_VERSION, name, exportedAt: exportedAt.toISOString(), appearance };
}

/** "sotto-appearance-2026-12-10.json". */
export function appearanceFileName(now: Date): string {
  return `${STORE.name.toLowerCase()}-appearance-${now.toISOString().slice(0, 10)}.json`;
}

export type AppearanceFileResult =
  | { ok: true; appearance: Appearance; name: string | null }
  | { ok: false; message: string; problems: string[] };

const MAX_PROBLEMS_LISTED = 6;

/** "type.steps.body.max: Too big: expected number to be <=16". */
function describeIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, MAX_PROBLEMS_LISTED).map((issue) => {
    const path = issue.path.join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads a theme file's text: JSON, the envelope, then every token. A bare appearance (the object
 * inside the envelope) is accepted too, for files written by hand.
 */
export function parseAppearanceFile(text: string): AppearanceFileResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, message: "This file is not JSON. Choose a theme file exported from this page.", problems: [] };
  }
  if (isObject(data) && !("format" in data) && "colors" in data) {
    const bare = appearanceSchema.safeParse(data);
    if (bare.success) return { ok: true, appearance: bare.data, name: null };
    return { ok: false, message: "Some tokens in this theme are missing or out of range.", problems: describeIssues(bare.error) };
  }
  if (!isObject(data) || data.format !== APPEARANCE_FILE_FORMAT) {
    return { ok: false, message: "This JSON file is not a SOTTO theme. Choose a file exported from this page.", problems: [] };
  }
  const parsed = appearanceFileSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, message: "Some tokens in this theme are missing or out of range.", problems: describeIssues(parsed.error) };
  }
  return { ok: true, appearance: parsed.data.appearance, name: parsed.data.name ?? null };
}

export const appearanceNoteSchema = z.string().trim().max(APPEARANCE_NOTE_MAX_LENGTH, "Keep the note under 120 characters.");

export const appearanceRevisionIdSchema = z.string().trim().refine(isValidEntityId, "This version no longer exists.");

export type AppearanceFormResult =
  | { ok: true; appearance: Appearance }
  | { ok: false; message: string; problems: string[] };

/** The editor posts the whole appearance as JSON in one hidden field. */
export function readAppearanceJson(value: FormDataEntryValue | null): AppearanceFormResult {
  if (typeof value !== "string" || value.length > MAX_APPEARANCE_FILE_BYTES) {
    return { ok: false, message: "The appearance could not be read. Reload the page and try again.", problems: [] };
  }
  let data: unknown;
  try {
    data = JSON.parse(value);
  } catch {
    return { ok: false, message: "The appearance could not be read. Reload the page and try again.", problems: [] };
  }
  const parsed = appearanceSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, message: "Some tokens are missing or out of range.", problems: describeIssues(parsed.error) };
  }
  return { ok: true, appearance: parsed.data };
}

/** Problems that block a save: every text and control pair must meet WCAG 2.2 AA. */
export function contrastProblems(appearance: Appearance): string[] {
  return contrastChecks(appearance)
    .filter((check) => !check.passes)
    .map((check) => `${describeCheck(check)}: ${formatRatio(check.ratio)}:1, needs ${check.target}:1`);
}

export function contrastBlockMessage(count: number): string {
  return count === 1
    ? "One colour pair is below WCAG AA contrast. Fix it before you save."
    : `${count} colour pairs are below WCAG AA contrast. Fix them before you save.`;
}
