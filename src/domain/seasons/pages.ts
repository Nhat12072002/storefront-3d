/**
 * Which kind of page a path is, for a season's "Show on" choices. The store decides in two places
 * that must agree: an inline script before the first paint (so the ribbon and the accent never
 * flash) and a client effect on every navigation. Both read PAGE_GROUP_RULES, so the script embeds
 * the same table as JSON instead of a second copy of the logic.
 */
import type { PageGroup } from "./kinds";

/**
 * Path prefixes per group, matched as the whole path or the path followed by "/". The home page is
 * "/" alone. Paths outside every rule (development pages, the product renderer) show no season.
 */
export const PAGE_GROUP_RULES: ReadonlyArray<readonly [PageGroup, readonly string[]]> = [
  ["admin", ["/admin"]],
  ["checkout", ["/checkout"]],
  ["cart", ["/cart"]],
  ["product", ["/products"]],
  ["shop", ["/shop", "/collections", "/search"]],
  ["account", ["/account", "/wishlist"]],
  ["content", ["/about", "/contact", "/faq", "/policies", "/track-order"]],
];

export const PAGE_GROUP_LABELS: Readonly<Record<PageGroup, string>> = {
  home: "Home",
  shop: "Shop, collections and search",
  product: "Product pages",
  content: "About, help and policies",
  account: "Account and wishlist",
  cart: "Cart",
  checkout: "Checkout",
  admin: "Admin",
};

/** The group of `pathname`, or null for a page no season decorates. */
export function pageGroupFor(pathname: string): PageGroup | null {
  if (pathname === "/" || pathname === "") return "home";
  for (const [group, prefixes] of PAGE_GROUP_RULES) {
    if (prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return group;
  }
  return null;
}

/** True when a season that shows on `pages` shows on the page at `pathname`. */
export function showsOnPath(pages: readonly PageGroup[], pathname: string): boolean {
  const group = pageGroupFor(pathname);
  return group !== null && pages.includes(group);
}
