/**
 * Levels: the role editor's Basic mode. Each area offers a few fixed key sets (None, View, Edit, Full)
 * instead of one checkbox per key; the Detailed mode edits the same keys one by one. Both modes edit
 * one set, so switching never loses a key: an area whose keys match no level reads as "custom" until
 * a level is picked, which replaces that area's keys and leaves the other areas alone.
 *
 * Every level is closed under implication, and implications never cross areas, so applying a level
 * to one area cannot change another.
 */
import {
  AREA_PERMISSIONS,
  PERMISSIONS,
  closePermissions,
  type Permission,
  type PermissionArea,
} from "./permissions";

export const ACCESS_LEVELS = ["none", "view", "edit", "full"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
/** What an area's keys read as: a level, or "custom" when they match none. */
export type AreaLevelState = AccessLevel | "custom";

export const ACCESS_LEVEL_LABELS: Readonly<Record<AccessLevel, string>> = {
  none: "None",
  view: "View",
  edit: "Edit",
  full: "Full",
};

type LevelKeys = Partial<Record<Exclude<AccessLevel, "none">, readonly Permission[]>>;

const viewOnly = (area: PermissionArea): LevelKeys => ({ view: [`${area}.view` as Permission] });
const viewAndFull = (area: PermissionArea): LevelKeys => ({ ...viewOnly(area), full: AREA_PERMISSIONS[area] });

/** The levels each area offers beyond None. A missing level is not shown for that area. */
export const AREA_LEVELS: Readonly<Record<PermissionArea, LevelKeys>> = {
  reports: viewOnly("reports"),
  orders: {
    ...viewAndFull("orders"),
    edit: closePermissions(["orders.fulfil", "orders.note"]),
  },
  products: {
    ...viewAndFull("products"),
    edit: closePermissions(["products.edit", "products.pictures"]),
  },
  categories: viewAndFull("categories"),
  coupons: viewAndFull("coupons"),
  customers: viewAndFull("customers"),
  reviews: viewAndFull("reviews"),
  messages: viewAndFull("messages"),
  newsletter: {
    ...viewAndFull("newsletter"),
    edit: closePermissions(["newsletter.manage"]),
  },
  appearance: viewAndFull("appearance"),
  seasons: viewAndFull("seasons"),
  users: {
    ...viewAndFull("users"),
    edit: closePermissions(["users.create", "users.sign_out", "users.disable", "users.reset_password"]),
  },
  roles: viewAndFull("roles"),
  audit: viewOnly("audit"),
};

/** The levels an area offers, None first, in the order the radio group lists them. */
export function levelsOf(area: PermissionArea): AccessLevel[] {
  return ACCESS_LEVELS.filter((level) => level === "none" || AREA_LEVELS[area][level] !== undefined);
}

/** The keys a level grants in its area, closed and sorted. Throws for a level the area does not offer. */
export function keysForLevel(area: PermissionArea, level: AccessLevel): Permission[] {
  if (level === "none") return [];
  const keys = AREA_LEVELS[area][level];
  if (!keys) throw new Error(`The ${area} area has no ${level} level`);
  return closePermissions(keys);
}

function sameKeys(a: readonly Permission[], b: readonly Permission[]): boolean {
  return a.length === b.length && a.every((key, index) => key === b[index]);
}

/** The level an area's part of `keys` matches, or "custom". */
export function levelOf(area: PermissionArea, keys: Iterable<string>): AreaLevelState {
  const inArea = closePermissions(keys).filter((key) => PERMISSIONS[key].area === area);
  return levelsOf(area).find((level) => sameKeys(keysForLevel(area, level), inArea)) ?? "custom";
}

/** `keys` with the area's keys replaced by the level's, closed. */
export function applyLevel(keys: Iterable<string>, area: PermissionArea, level: AccessLevel): Permission[] {
  const others = closePermissions(keys).filter((key) => PERMISSIONS[key].area !== area);
  return closePermissions([...others, ...keysForLevel(area, level)]);
}
