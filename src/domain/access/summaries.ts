/**
 * Access in words: what a key set lets someone do, area by area, and what changes between two sets.
 * The account sheet, the "Your access" panel, the role editor's aside and the role-change dialogs
 * all describe access through here, so one set reads the same everywhere.
 */
import { padFigure } from "@/lib/utils";

import { levelOf, type AreaLevelState } from "./levels";
import {
  ALL_PERMISSIONS,
  AREA_LABELS,
  AREA_PERMISSIONS,
  PERMISSIONS,
  PERMISSION_AREAS,
  closePermissions,
  type Permission,
  type PermissionArea,
} from "./permissions";

export interface AreaAccess {
  area: PermissionArea;
  /** "03": the area's number in the role matrix. */
  number: string;
  label: string;
  level: AreaLevelState;
  /** In catalogue order, the view key first. */
  held: Permission[];
  missing: Permission[];
  /** "See products, edit product details and update product pictures", or "Everything". */
  summary: string;
}

export interface AccessDescription {
  /** Only the areas the set reaches, in matrix order. */
  areas: AreaAccess[];
  count: number;
  total: number;
  /** "28 of 42". */
  countLabel: string;
}

export interface AccessDiff {
  /** Keys only the new set holds. Money and access keys first, then in catalogue order. */
  gains: Permission[];
  /** Keys only the old set holds, ordered the same way. */
  losses: Permission[];
}

const CATALOGUE_ORDER = new Map((Object.keys(PERMISSIONS) as Permission[]).map((key, index) => [key, index]));

function inCatalogueOrder(keys: Iterable<Permission>): Permission[] {
  return [...keys].sort((a, b) => (CATALOGUE_ORDER.get(a) ?? 0) - (CATALOGUE_ORDER.get(b) ?? 0));
}

/** "a", "a and b", "a, b and c". */
export function joinWords(words: readonly string[], conjunction: "and" | "or" = "and"): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} ${conjunction} ${words[words.length - 1]}`;
}

/** The keys' phrases as one clause: "change prices and change stock counts". */
export function phraseList(keys: readonly Permission[], conjunction: "and" | "or" = "and"): string {
  return joinWords(inCatalogueOrder(keys).map((key) => PERMISSIONS[key].phrase), conjunction);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function describeArea(area: PermissionArea, held: Permission[]): AreaAccess {
  const all = AREA_PERMISSIONS[area];
  const level = levelOf(area, held);
  const isEverything = all.length > 1 && held.length === all.length;
  return {
    area,
    number: padFigure(PERMISSION_AREAS.indexOf(area) + 1),
    label: AREA_LABELS[area],
    level,
    held,
    missing: all.filter((key) => !held.includes(key)),
    summary: isEverything ? "Everything" : capitalize(phraseList(held)),
  };
}

/** Pass the effective set: the Owner's is every key. */
export function describeAccess(keys: Iterable<string>): AccessDescription {
  const closed = closePermissions(keys);
  const areas = PERMISSION_AREAS.flatMap((area) => {
    const held = inCatalogueOrder(closed.filter((key) => PERMISSIONS[key].area === area));
    return held.length > 0 ? [describeArea(area, held)] : [];
  });
  const total = ALL_PERMISSIONS.length;
  return { areas, count: closed.length, total, countLabel: `${closed.length} of ${total}` };
}

function isFlagged(key: Permission): boolean {
  const sensitivity: readonly string[] = PERMISSIONS[key].sensitivity;
  return sensitivity.includes("money") || sensitivity.includes("access");
}

/** Money and access first, because those are the changes a reviewer must not miss. */
export function sortForReview(keys: Iterable<Permission>): Permission[] {
  const ordered = inCatalogueOrder(keys);
  return [...ordered.filter(isFlagged), ...ordered.filter((key) => !isFlagged(key))];
}

/** What moving from one set to another gives and takes. `null` is a customer: no keys. */
export function diffAccess(before: Iterable<string> | null, after: Iterable<string> | null): AccessDiff {
  const from = new Set(closePermissions(before ?? []));
  const to = new Set(closePermissions(after ?? []));
  return {
    gains: sortForReview([...to].filter((key) => !from.has(key))),
    losses: sortForReview([...from].filter((key) => !to.has(key))),
  };
}
