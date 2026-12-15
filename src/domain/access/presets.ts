/**
 * The preset roles. The migration inserts them, the seed upserts them and the staff seed gives one
 * test account each; in production they are ordinary roles an Owner may edit, except Owner itself,
 * which is fixed. The fixed ids double as the "Preset" mark, so no second identifier has to be kept
 * in step with them.
 *
 * Every lower preset sits strictly below Manager, which sits strictly below Admin (every key), so an
 * Admin can assign every preset but Owner and Admin, and no other preset can assign anything.
 */
import { ALL_PERMISSIONS, OWNER_ROLE_ID, closePermissions, type Permission } from "./permissions";

export { OWNER_ROLE_ID };

export interface PresetRole {
  id: string;
  name: string;
  /** The uniqueness key the database enforces: see roleNameKey. */
  nameKey: string;
  description: string;
  /** Closed and sorted, as stored. The Owner stores none and holds every key in code. */
  permissions: readonly Permission[];
}

const WHITESPACE_RUN = /\s+/g;

/** Trimmed, inner whitespace collapsed, lower-cased: "  Catalog   Editor" and "catalog editor" clash. */
export function roleNameKey(name: string): string {
  return name.trim().replace(WHITESPACE_RUN, " ").toLowerCase();
}

function preset(id: string, name: string, description: string, keys: readonly Permission[]): PresetRole {
  return { id, name, nameKey: roleNameKey(name), description, permissions: closePermissions(keys) };
}

const MANAGER_KEYS: readonly Permission[] = [
  "reports.view",
  "orders.fulfil",
  "orders.note",
  "orders.cancel",
  "products.create",
  "products.edit",
  "products.price",
  "products.stock",
  "products.publish",
  "products.archive",
  "products.pictures",
  "categories.manage",
  "coupons.manage",
  "customers.manage",
  "reviews.moderate",
  "messages.manage",
  "newsletter.manage",
  "appearance.view",
  "seasons.edit",
];

const VIEWER_KEYS: readonly Permission[] = [
  "reports.view",
  "orders.view",
  "products.view",
  "categories.view",
  "coupons.view",
  "customers.view",
  "reviews.view",
  "messages.view",
  "newsletter.view",
  "appearance.view",
  "seasons.view",
];

/** In the order the roles list shows them: from every key down. */
export const PRESET_ROLES: readonly PresetRole[] = [
  preset(OWNER_ROLE_ID, "Owner", "Every permission, now and later. Cannot be changed or deleted.", []),
  // Stored explicitly, so a key added to the catalogue later reaches Owners only until it is granted.
  preset("role-admin", "Admin", "Runs the whole shop and the staff below Admin.", ALL_PERMISSIONS),
  preset("role-manager", "Manager", "Runs the shop day to day.", MANAGER_KEYS),
  preset("role-catalog", "Catalog editor", "Writes product pages and pictures and keeps categories in order.", [
    "products.edit",
    "products.pictures",
    "categories.manage",
  ]),
  preset("role-warehouse", "Warehouse", "Packs and ships orders and counts stock.", [
    "orders.fulfil",
    "orders.note",
    "products.stock",
  ]),
  preset("role-support", "Support", "Answers customers.", [
    "orders.note",
    "customers.manage",
    "reviews.moderate",
    "messages.manage",
    "newsletter.manage",
  ]),
  preset("role-viewer", "Viewer", "Sees every shop area and changes nothing.", VIEWER_KEYS),
];

export const PRESET_ROLE_IDS: readonly string[] = PRESET_ROLES.map((role) => role.id);

/** Preset roles carry a mark in the roles list; custom roles get cuids, which never match. */
export function isPresetRoleId(roleId: string): boolean {
  return PRESET_ROLE_IDS.includes(roleId);
}
