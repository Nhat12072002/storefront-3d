/**
 * The role editor's state: one closed set of keys, edited in two modes. Basic picks a level per area
 * (src/domain/access/levels.ts), Detailed ticks keys one by one; both change the same set, so
 * switching modes never loses a key. Pure, so the editor and the unit tests agree on every rule the
 * screen applies before the server applies them again:
 * - the set is always closed under implication: ticking a key ticks what it brings, and a key that
 *   another held key brings cannot be unticked on its own (it shows "Included by …");
 * - a key the actor does not hold cannot be ticked, nor a level that includes one ("Not in your own
 *   access"): nobody grants what they lack.
 */
import { levelOf, levelsOf, keysForLevel, applyLevel, type AccessLevel, type AreaLevelState } from "@/domain/access/levels";
import {
  AREA_LABELS,
  PERMISSIONS,
  PERMISSION_AREAS,
  closePermissions,
  includedBy,
  type Permission,
  type PermissionArea,
} from "@/domain/access/permissions";
import { diffAccess, sortForReview } from "@/domain/access/summaries";
import { padFigure } from "@/lib/utils";

export type EditorMode = "basic" | "detailed";

export interface RoleEditorState {
  /** Closed and sorted. */
  keys: Permission[];
  mode: EditorMode;
  /** The keys the actor holds; fixed for the editor's life. */
  grantable: readonly Permission[];
}

export type RoleEditorAction =
  | { type: "toggle"; key: Permission; checked: boolean }
  | { type: "level"; area: PermissionArea; level: AccessLevel }
  | { type: "mode"; mode: EditorMode }
  /** Start over from stored keys (the role was saved, or reloaded with a newer version). */
  | { type: "reset"; keys: readonly Permission[] };

/** Every area sits on one of its levels: Basic can show the whole set. */
export function isOnLevels(keys: Iterable<string>): boolean {
  const closed = closePermissions(keys);
  return PERMISSION_AREAS.every((area) => levelOf(area, closed) !== "custom");
}

/** Basic for a blank role and for a set Basic can show; Detailed when some area is custom. */
export function initialMode(keys: readonly Permission[]): EditorMode {
  return isOnLevels(keys) ? "basic" : "detailed";
}

export function initialEditorState(keys: readonly Permission[], grantable: readonly Permission[]): RoleEditorState {
  return { keys: closePermissions(keys), mode: initialMode(keys), grantable };
}

function holdsAll(grantable: readonly Permission[], keys: readonly Permission[]): boolean {
  const held = new Set(grantable);
  return keys.every((key) => held.has(key));
}

/** Tick a key (with what it implies) or untick it, unless another held key brings it along. */
export function toggleKey(state: RoleEditorState, key: Permission, checked: boolean): Permission[] {
  if (checked) {
    const next = closePermissions([...state.keys, key]);
    return holdsAll(state.grantable, next) ? next : state.keys;
  }
  if (includedBy(key, state.keys).length > 0) return state.keys;
  return state.keys.filter((held) => held !== key);
}

/** Replace one area's keys by a level's, when the actor holds all of them. */
export function setLevel(state: RoleEditorState, area: PermissionArea, level: AccessLevel): Permission[] {
  if (!levelsOf(area).includes(level) || !holdsAll(state.grantable, keysForLevel(area, level))) return state.keys;
  return applyLevel(state.keys, area, level);
}

export function roleEditorReducer(state: RoleEditorState, action: RoleEditorAction): RoleEditorState {
  switch (action.type) {
    case "toggle": {
      const keys = toggleKey(state, action.key, action.checked);
      return keys === state.keys ? state : { ...state, keys };
    }
    case "level": {
      const keys = setLevel(state, action.area, action.level);
      return keys === state.keys ? state : { ...state, keys };
    }
    case "mode":
      return action.mode === state.mode ? state : { ...state, mode: action.mode };
    case "reset":
      return { ...state, keys: closePermissions(action.keys) };
  }
}

// ───────────────────────────── What a control shows ─────────────────────────────

/** "Included by Create products", or "Not in your own access": why a box cannot be changed. */
export type KeyLock = { kind: "implied"; by: Permission[] } | { kind: "not_held" } | null;

export interface KeyView {
  key: Permission;
  checked: boolean;
  lock: KeyLock;
}

/** One checkbox of the Detailed matrix. */
export function keyView(state: Pick<RoleEditorState, "keys" | "grantable">, key: Permission): KeyView {
  const checked = state.keys.includes(key);
  const by = checked ? includedBy(key, state.keys) : [];
  if (by.length > 0) return { key, checked, lock: { kind: "implied", by } };
  if (!state.grantable.includes(key)) return { key, checked, lock: { kind: "not_held" } };
  return { key, checked, lock: null };
}

/** "Included by Create products and Edit product details". */
export function includedByLabel(by: readonly Permission[]): string {
  const labels = by.map((key) => PERMISSIONS[key].label);
  const joined = labels.length <= 1 ? labels.join("") : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
  return `Included by ${joined}`;
}

export const NOT_IN_YOUR_ACCESS = "Not in your own access";

export interface LevelView {
  level: AccessLevel;
  checked: boolean;
  /** The level includes a key the actor lacks. */
  isBlocked: boolean;
}

export interface AreaLevelsView {
  area: PermissionArea;
  /** "03". */
  number: string;
  label: string;
  state: AreaLevelState;
  levels: LevelView[];
}

/** One row of Basic: the area's levels, which one the keys sit on, and which the actor may not pick. */
export function areaLevelsView(state: Pick<RoleEditorState, "keys" | "grantable">, area: PermissionArea): AreaLevelsView {
  const current = levelOf(area, state.keys);
  return {
    area,
    number: padFigure(PERMISSION_AREAS.indexOf(area) + 1),
    label: AREA_LABELS[area],
    state: current,
    levels: levelsOf(area).map((level) => ({
      level,
      checked: current === level,
      isBlocked: !holdsAll(state.grantable, keysForLevel(area, level)),
    })),
  };
}

/**
 * The set holds every key the actor holds: equal sets are peers, so unless the actor is an Owner
 * the save would be refused. The editor says so before anyone presses Save.
 */
export function reachesActor(keys: readonly Permission[], grantable: readonly Permission[], mustStayBelow: boolean): boolean {
  return mustStayBelow && grantable.length > 0 && holdsAll(keys, grantable);
}

// ───────────────────────────── Review ─────────────────────────────

export interface AreaChange {
  area: PermissionArea;
  number: string;
  label: string;
  /** Money and access keys first, then in catalogue order. */
  keys: Permission[];
  /** It holds a money or access key: listed before the other areas. */
  isFlagged: boolean;
}

function isFlagged(key: Permission): boolean {
  const sensitivity: readonly string[] = PERMISSIONS[key].sensitivity;
  return sensitivity.includes("money") || sensitivity.includes("access");
}

/** Keys grouped by area, areas with money or access keys first, each in matrix order. */
export function groupByArea(keys: readonly Permission[]): AreaChange[] {
  const groups = PERMISSION_AREAS.flatMap((area, index): AreaChange[] => {
    const inArea = sortForReview(keys.filter((key) => PERMISSIONS[key].area === area));
    if (inArea.length === 0) return [];
    return [{ area, number: padFigure(index + 1), label: AREA_LABELS[area], keys: inArea, isFlagged: inArea.some(isFlagged) }];
  });
  return [...groups.filter((group) => group.isFlagged), ...groups.filter((group) => !group.isFlagged)];
}

export interface RoleReview {
  added: AreaChange[];
  removed: AreaChange[];
  addedCount: number;
  removedCount: number;
  name: { from: string; to: string } | null;
  descriptionChanged: boolean;
  hasChanges: boolean;
  /** Keys are added: the save asks for the actor's password (rules.ts requiresStepUp). */
  needsPassword: boolean;
}

/** What a save would change, as the "Review changes" dialog lists it. Names compare as the server saves them. */
export function reviewChanges(
  stored: { name: string; description: string; keys: readonly Permission[] },
  next: { name: string; description: string; keys: readonly Permission[] },
): RoleReview {
  const { gains, losses } = diffAccess(stored.keys, next.keys);
  const name = stored.name === next.name ? null : { from: stored.name, to: next.name };
  const descriptionChanged = stored.description !== next.description;
  return {
    added: groupByArea(gains),
    removed: groupByArea(losses),
    addedCount: gains.length,
    removedCount: losses.length,
    name,
    descriptionChanged,
    hasChanges: gains.length + losses.length > 0 || name !== null || descriptionChanged,
    needsPassword: gains.length > 0,
  };
}
