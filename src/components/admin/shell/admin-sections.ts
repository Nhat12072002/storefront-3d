/**
 * The sections of the admin, in the order the navigation numbers them, and how a path maps onto
 * them. Pure data and functions: the navigation (client), the page headers (server) and the
 * fallbacks all read the same list, so a section is named and numbered one way everywhere.
 */
import { routes } from "@/config/routes";
import { padFigure } from "@/lib/utils";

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
  | "settings";

export interface AdminSection {
  key: AdminSectionKey;
  label: string;
  href: string;
  /** "02": the section's place in the navigation, printed beside it and in the sheet note. */
  number: string;
}

const SECTION_LIST: ReadonlyArray<Omit<AdminSection, "number">> = [
  { key: "overview", label: "Overview", href: routes.admin() },
  { key: "orders", label: "Orders", href: routes.adminOrders() },
  { key: "products", label: "Products", href: routes.adminProducts() },
  { key: "categories", label: "Categories", href: routes.adminCategories() },
  { key: "coupons", label: "Coupons", href: routes.adminCoupons() },
  { key: "customers", label: "Customers", href: routes.adminCustomers() },
  { key: "reviews", label: "Reviews", href: routes.adminReviews() },
  { key: "messages", label: "Messages", href: routes.adminMessages() },
  { key: "newsletter", label: "Newsletter", href: routes.adminNewsletter() },
  { key: "settings", label: "Settings", href: routes.adminSettings() },
];

export const ADMIN_SECTIONS: readonly AdminSection[] = SECTION_LIST.map((section, index) => ({
  ...section,
  number: padFigure(index + 1),
}));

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

export function matchAdminSection(section: AdminSection, pathname: string): AdminNavMatch {
  const path = pathname.replace(TRAILING_SLASHES, "") || "/";
  if (path === section.href) return "page";
  // The overview is the root of the admin, so it never counts as the section of the other pages.
  if (section.key !== "overview" && path.startsWith(`${section.href}/`)) return "section";
  return null;
}

/** The section a path belongs to, or null outside the admin. */
export function findAdminSection(pathname: string): AdminSection | null {
  return ADMIN_SECTIONS.find((section) => matchAdminSection(section, pathname) !== null) ?? null;
}
