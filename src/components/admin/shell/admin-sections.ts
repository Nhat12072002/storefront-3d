/**
 * The sections of the admin, in the order the navigation numbers them, how a path maps onto them,
 * and what each path needs. Pure data and functions: the navigation (client), the page headers
 * (server), the fallbacks and src/proxy.ts all read the same list, so a section is named, numbered
 * and gated one way everywhere. It imports `can` and types only, which keeps the permission
 * catalogue out of the client bundle.
 */
import { routes } from "@/config/routes";
import { can } from "@/domain/access/can";
import { padFigure } from "@/lib/format/figure";
import type { AccessRequirement, StaffAccess } from "@/types/access";

export type AdminSectionKey =
  | "overview"
  | "orders"
  | "products"
  | "categories"
  | "coupons"
  | "customers"
  | "reviews"
  | "messages"
  | "newsletter"
  | "settings"
  | "users"
  | "roles"
  | "audit";

export interface AdminSection {
  key: AdminSectionKey;
  label: string;
  href: string;
  /** "02": the section's place in the navigation, printed beside it and in the sheet note. */
  number: string;
  /** What opens the section and every path under it that no sub-path rule claims. */
  access: AccessRequirement;
}

const SECTION_LIST: ReadonlyArray<Omit<AdminSection, "number">> = [
  { key: "overview", label: "Overview", href: routes.admin(), access: "staff" },
  { key: "orders", label: "Orders", href: routes.adminOrders(), access: "orders.view" },
  { key: "products", label: "Products", href: routes.adminProducts(), access: "products.view" },
  { key: "categories", label: "Categories", href: routes.adminCategories(), access: "categories.view" },
  { key: "coupons", label: "Coupons", href: routes.adminCoupons(), access: "coupons.view" },
  { key: "customers", label: "Customers", href: routes.adminCustomers(), access: "customers.view" },
  { key: "reviews", label: "Reviews", href: routes.adminReviews(), access: "reviews.view" },
  { key: "messages", label: "Messages", href: routes.adminMessages(), access: "messages.view" },
  { key: "newsletter", label: "Newsletter", href: routes.adminNewsletter(), access: "newsletter.view" },
  // Either half of Settings opens the index; each half's own page needs its own key (SUBPATH_RULES).
  {
    key: "settings",
    label: "Settings",
    href: routes.adminSettings(),
    access: { anyOf: ["appearance.view", "seasons.view"] },
  },
  { key: "users", label: "Users", href: routes.adminUsers(), access: "users.view" },
  { key: "roles", label: "Roles", href: routes.adminRoles(), access: "roles.view" },
  { key: "audit", label: "Audit log", href: routes.adminAudit(), access: "audit.view" },
];

export const ADMIN_SECTIONS: readonly AdminSection[] = SECTION_LIST.map((section, index) => ({
  ...section,
  number: padFigure(index + 1),
}));

/**
 * Paths inside a section that need more than the section's own key. They are matched before the
 * section, so "new" is never read as an id: /admin/products/new needs products.create, while
 * /admin/products/<id> needs products.view.
 */
const SUBPATH_RULES: ReadonlyArray<{ path: string; access: AccessRequirement }> = [
  { path: routes.adminProductNew(), access: "products.create" },
  { path: routes.adminCouponNew(), access: "coupons.manage" },
  { path: routes.adminNewsletterExport(), access: "newsletter.export" },
  { path: routes.adminAppearance(), access: "appearance.view" },
  { path: routes.adminSeasons(), access: "seasons.view" },
  { path: routes.adminUserNew(), access: "users.create" },
  { path: routes.adminRoleNew(), access: "roles.manage" },
];

const SECTIONS_BY_KEY = new Map(ADMIN_SECTIONS.map((section) => [section.key, section]));

export function getAdminSection(key: AdminSectionKey): AdminSection {
  const section = SECTIONS_BY_KEY.get(key);
  if (!section) throw new Error(`Unknown admin section: ${key}`);
  return section;
}

/** "Sheet 02 — Orders": the note on the right of every admin page's rule. */
export function adminSheetNote(section: AdminSection): string {
  return `Sheet ${section.number} — ${section.label}`;
}

/** A link is the page itself, the section the page belongs to (an order under Orders), or neither. */
export type AdminNavMatch = "page" | "section" | null;

const TRAILING_SLASHES = /\/+$/;

function normalizePath(pathname: string): string {
  return pathname.replace(TRAILING_SLASHES, "") || "/";
}

/**
 * The path a request asks for, as the router resolves it: percent-decoded once, trailing slashes
 * dropped. A URL's pathname keeps its escapes (/%61dmin/users, /admin/products/%6eew), while Next.js
 * serves the page of the decoded path (/admin/users, /admin/products/new), so src/proxy.ts judges this
 * one. Null when it does not decode (a stray "%"): no page answers it.
 */
export function requestPathOf(pathname: string): string | null {
  try {
    return normalizePath(decodeURIComponent(pathname));
  } catch {
    return null;
  }
}

/** The path itself or anything below it: /admin/users/new and /admin/users/new/x, never /admin/users/newer. */
function isAtOrBelow(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`);
}

/** The admin itself or a page in it: /admin and /admin/..., never /administrator. */
export function isAdminPath(path: string): boolean {
  return isAtOrBelow(normalizePath(path), routes.admin());
}

export function matchAdminSection(section: AdminSection, pathname: string): AdminNavMatch {
  const path = normalizePath(pathname);
  if (path === section.href) return "page";
  // The overview is the root of the admin, so it never counts as the section of the other pages.
  if (section.key !== "overview" && path.startsWith(`${section.href}/`)) return "section";
  return null;
}

/** The section a path belongs to, or null outside the admin. */
export function findAdminSection(pathname: string): AdminSection | null {
  return ADMIN_SECTIONS.find((section) => matchAdminSection(section, pathname) !== null) ?? null;
}

/**
 * What a path under /admin needs: its sub-path rule, else its section's rule, else Owner only. Deny by
 * default: a page added outside every section stays closed to all but Owners until it is given a rule
 * (tests/unit/access-admin-paths.test.ts fails CI on such a page).
 */
export function adminPathRequirement(pathname: string): AccessRequirement {
  const path = normalizePath(pathname);
  const rule = SUBPATH_RULES.find((candidate) => isAtOrBelow(path, candidate.path));
  if (rule) return rule.access;
  return findAdminSection(path)?.access ?? "owner";
}

export type AdminRequestDecision = "allow" | "not-found" | "change-password";

/**
 * What the proxy does with a signed-in visitor on an admin path. No staff access: not found, like any
 * missing page. A password change due: to the account settings first, whatever the path. Otherwise the
 * path's requirement decides between allow and not found.
 */
export function decideAdminRequest(pathname: string, access: StaffAccess | null): AdminRequestDecision {
  if (!access) return "not-found";
  if (access.mustChangePassword) return "change-password";
  return can(access, adminPathRequirement(pathname)) ? "allow" : "not-found";
}

/** The sections this access may open, in navigation order: what the navigation lists. */
export function visibleAdminSections(access: StaffAccess): AdminSectionKey[] {
  return ADMIN_SECTIONS.filter((section) => can(access, section.access)).map((section) => section.key);
}
