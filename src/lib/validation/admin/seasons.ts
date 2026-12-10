import type { z } from "zod";

import { SEASON_INFO, SEASON_IDS, seasonsSchema, type SeasonId, type SeasonSettings } from "@/domain/seasons";

/**
 * The seasons editor posts every season as one JSON document. The schema (src/domain/seasons) is
 * the whole check: enums, day limits, hex colours, ribbon text lengths and safe links.
 */

/** Far above a real document (about 4 KB), so only junk is refused before parsing. */
export const MAX_SEASONS_JSON_BYTES = 32 * 1024;

const MAX_PROBLEMS_LISTED = 6;

export type SeasonsFormResult =
  | { ok: true; settings: SeasonSettings }
  | { ok: false; message: string; problems: string[]; fieldErrors: Record<string, string[]> };

const UNREADABLE = "The seasons could not be read. Reload the page and try again.";

/** "Tết Nguyên Đán, ribbon text: Keep the ribbon under 90 characters." */
function describeIssue(issue: z.core.$ZodIssue): string {
  const [, id, ...rest] = issue.path;
  const name = SEASON_IDS.includes(id as SeasonId) ? SEASON_INFO[id as SeasonId].name : null;
  const field = rest.map(String).join(" ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  if (!name) return issue.message;
  return field ? `${name}, ${field}: ${issue.message}` : `${name}: ${issue.message}`;
}

export function readSeasonsJson(value: unknown): SeasonsFormResult {
  if (typeof value !== "string" || value.length > MAX_SEASONS_JSON_BYTES) {
    return { ok: false, message: UNREADABLE, problems: [], fieldErrors: {} };
  }
  let data: unknown;
  try {
    data = JSON.parse(value);
  } catch {
    return { ok: false, message: UNREADABLE, problems: [], fieldErrors: {} };
  }
  const parsed = seasonsSchema.safeParse(data);
  if (parsed.success) return { ok: true, settings: parsed.data };
  // Field errors are keyed "tet.ribbon.text", the path inside `seasons`, so the editor can place them.
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.slice(1).map(String).join(".") || "seasons";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  const problems = parsed.error.issues.slice(0, MAX_PROBLEMS_LISTED).map(describeIssue);
  return { ok: false, message: "Some seasons need a fix before they can be saved.", problems, fieldErrors };
}
