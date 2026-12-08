/**
 * Navigation map of the storefront shell: the header's primary items, the shortcuts and link
 * columns of the mega menu, the mobile sheet and the footer, and the pictures that stand for
 * categories and collections.
 *
 * The category, collection and brand lists themselves come from the catalog (getCategories,
 * getCollections, getBrands), so a menu never offers something the store does not sell. Everything
 * here is static and client-safe; every link is built with routes.*.
 */
import type { EditorialImageId } from "@/config/editorial-images";
import { listingSearchParams, routes } from "@/config/routes";

export interface NavLink {
  label: string;
  href: string;
}

/** The three mega menu panels of the header. */
export type MegaMenuId = "shop" | "collections" | "brands";

export type PrimaryNavItem =
  | { kind: "menu"; id: MegaMenuId; label: string }
  | { kind: "link"; id: string; label: string; href: string; matchPrefix: string };

/** Header items, left to right. Menu items open a panel; link items navigate. */
export const PRIMARY_NAV: readonly PrimaryNavItem[] = [
  { kind: "menu", id: "shop", label: "Shop" },
  { kind: "menu", id: "collections", label: "Collections" },
  { kind: "menu", id: "brands", label: "Brands" },
  { kind: "link", id: "studio", label: "Studio", href: routes.about(), matchPrefix: routes.about() },
];

/** Path prefixes that mark a menu item as the current section ("Shop" while browsing /shop/…). */
export const MENU_MATCH_PREFIXES: Record<MegaMenuId, readonly string[]> = {
  shop: [routes.shop(), "/products"],
  collections: ["/collections"],
  brands: [],
};

/** Listing shortcuts under the category list of the Shop panel and the mobile sheet. */
export const SHOP_SHORTCUTS: readonly NavLink[] = [
  { label: "All products", href: routes.shop() },
  { label: "New arrivals", href: `${routes.shop()}${listingSearchParams({ sort: "newest" })}` },
  { label: "On sale", href: `${routes.shop()}${listingSearchParams({ onSale: true })}` },
];

export const HELP_LINKS: readonly NavLink[] = [
  { label: "Track an order", href: routes.trackOrder() },
  { label: "Shipping", href: routes.policy("shipping") },
  { label: "Returns", href: routes.policy("returns") },
  { label: "Questions and answers", href: routes.faq() },
  { label: "Contact the studio", href: routes.contact() },
];

export const ACCOUNT_LINKS: readonly NavLink[] = [
  { label: "Account", href: routes.account() },
  { label: "Orders", href: routes.accountOrders() },
  { label: "Wishlist", href: routes.wishlist() },
];

export const STUDIO_LINKS: readonly NavLink[] = [
  { label: "About the studio", href: routes.about() },
  { label: "Contact", href: routes.contact() },
];

export const LEGAL_LINKS: readonly NavLink[] = [
  { label: "Privacy", href: routes.policy("privacy") },
  { label: "Terms", href: routes.policy("terms") },
];

/** Brands have no page of their own: a brand link is the shop filtered by that brand. */
export function brandHref(brandSlug: string): string {
  return `${routes.shop()}${listingSearchParams({ brands: [brandSlug] })}`;
}

/** Editorial picture of a category ("category-<slug>"), when the manifest has one. */
export function categoryImageId(categorySlug: string): string {
  return `category-${categorySlug}`;
}

/** Editorial cover of a collection ("collection-<slug>"), when the manifest has one. */
export function collectionImageId(collectionSlug: string): string {
  return `collection-${collectionSlug}`;
}

/** Picture of the empty-state and not-found screens. */
export const EMPTY_STAND_IMAGE_ID: EditorialImageId = "empty-stand";
