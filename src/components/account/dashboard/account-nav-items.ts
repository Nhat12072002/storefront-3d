/**
 * The pages of the signed-in account and how the current path maps onto them: which navigation
 * link is active, and the trail the sheet rule prints. Pure functions over the path, so the server
 * fallback and the client navigation agree.
 */
import type { BreadcrumbItem } from "@/components/ui/breadcrumbs";
import { routes } from "@/config/routes";

export interface AccountNavItem {
  label: string;
  href: string;
}

/** The account pages in the order the navigation numbers them. */
export const ACCOUNT_NAV_ITEMS: readonly AccountNavItem[] = [
  { label: "Overview", href: routes.account() },
  { label: "Orders", href: routes.accountOrders() },
  { label: "Addresses", href: routes.accountAddresses() },
  { label: "Settings", href: routes.accountSettings() },
];

/** A link is the page itself, the section the page belongs to (an order under Orders), or neither. */
export type NavMatch = "page" | "section" | null;

export function matchNavItem(href: string, pathname: string): NavMatch {
  if (pathname === href) return "page";
  // The overview is the root of the area, so it never counts as the section of the other pages.
  if (href !== routes.account() && pathname.startsWith(`${href}/`)) return "section";
  return null;
}

export interface AccountTrail {
  items: BreadcrumbItem[];
  /** The sheet's name on the right of the rule: "Sheet — Orders". */
  note: string;
}

const HOME_CRUMB: BreadcrumbItem = { label: "Home", href: routes.home() };
const ACCOUNT_CRUMB: BreadcrumbItem = { label: "Account", href: routes.account() };

/** The trail before the account knows which page it is on (the static shell of a dynamic route). */
export const ACCOUNT_FALLBACK_TRAIL: AccountTrail = {
  items: [HOME_CRUMB, { label: "Account" }],
  note: "Sheet — Account",
};

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** "Home / Account / Orders" for a page, "Home / Account / Orders / SOT-7K4P2Q" for one order. */
export function accountTrail(pathname: string): AccountTrail {
  const orderPrefix = `${routes.accountOrders()}/`;
  if (pathname.startsWith(orderPrefix)) {
    const number = decodeSegment(pathname.slice(orderPrefix.length)).trim().toUpperCase();
    return {
      items: [HOME_CRUMB, ACCOUNT_CRUMB, { label: "Orders", href: routes.accountOrders() }, { label: number }],
      note: `Sheet — Order ${number}`,
    };
  }
  const page = ACCOUNT_NAV_ITEMS.find((item) => item.href === pathname);
  if (!page) return ACCOUNT_FALLBACK_TRAIL;
  return { items: [HOME_CRUMB, ACCOUNT_CRUMB, { label: page.label }], note: `Sheet — ${page.label}` };
}
