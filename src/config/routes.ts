/**
 * Route map. Build every internal link through these helpers so URLs stay consistent
 * and a route can be renamed in one place.
 */
import type { ProductListQuery } from "@/types/catalog";

/**
 * The only `returnTo` the role editor accepts (any other value is ignored): back to the add-account
 * form, which then preselects the new role.
 */
export const ROLE_RETURN_TO_NEW_ACCOUNT = "new-account";

export const routes = {
  home: () => "/",

  // Catalog
  shop: () => "/shop",
  category: (categorySlug: string) => `/shop/${categorySlug}`,
  collection: (collectionSlug: string) => `/collections/${collectionSlug}`,
  product: (productSlug: string) => `/products/${productSlug}`,
  search: (query?: string) => (query ? `/search?q=${encodeURIComponent(query)}` : "/search"),

  // Shopping
  cart: () => "/cart",
  checkout: () => "/checkout",
  checkoutSuccess: (orderNumber: string) => `/checkout/success?order=${encodeURIComponent(orderNumber)}`,
  wishlist: () => "/wishlist",
  trackOrder: () => "/track-order",

  // Account
  signIn: (next?: string) => (next ? `/account/sign-in?next=${encodeURIComponent(next)}` : "/account/sign-in"),
  signUp: (next?: string) => (next ? `/account/sign-up?next=${encodeURIComponent(next)}` : "/account/sign-up"),
  forgotPassword: () => "/account/forgot-password",
  resetPassword: (token: string) => `/account/reset-password?token=${encodeURIComponent(token)}`,
  account: () => "/account",
  accountOrders: () => "/account/orders",
  accountOrder: (orderNumber: string) => `/account/orders/${encodeURIComponent(orderNumber)}`,
  accountAddresses: () => "/account/addresses",
  accountSettings: () => "/account/settings",
  /** The settings with the notice that asks for a new password: where staff land while one is due. */
  accountPasswordRequired: () => "/account/settings?password=required",

  // Content
  about: () => "/about",
  contact: () => "/contact",
  faq: () => "/faq",
  policy: (slug: PolicySlug) => `/policies/${slug}`,

  // Admin
  admin: () => "/admin",
  adminProducts: () => "/admin/products",
  adminProductNew: () => "/admin/products/new",
  adminProduct: (productId: string) => `/admin/products/${productId}`,
  adminCategories: () => "/admin/categories",
  adminOrders: () => "/admin/orders",
  adminOrder: (orderId: string) => `/admin/orders/${orderId}`,
  adminCustomers: () => "/admin/customers",
  adminCustomer: (userId: string) => `/admin/customers/${userId}`,
  adminCoupons: () => "/admin/coupons",
  adminCouponNew: () => "/admin/coupons/new",
  adminCoupon: (couponId: string) => `/admin/coupons/${couponId}`,
  adminReviews: () => "/admin/reviews",
  adminMessages: () => "/admin/messages",
  adminMessage: (messageId: string) => `/admin/messages/${messageId}`,
  adminNewsletter: () => "/admin/newsletter",
  /** CSV of the subscriber list (a route handler); takes the list's search and filter params. */
  adminNewsletterExport: () => "/admin/newsletter/export",
  adminSettings: () => "/admin/settings",
  adminAppearance: () => "/admin/settings/appearance",
  adminSeasons: () => "/admin/settings/seasons",
  adminUsers: () => "/admin/users",
  /** The add-account form; `roleId` preselects a role (the one just made from that form's "New role"). */
  adminUserNew: (roleId?: string) =>
    roleId ? `/admin/users/new?roleId=${encodeURIComponent(roleId)}` : "/admin/users/new",
  adminUser: (userId: string) => `/admin/users/${userId}`,
  adminRoles: () => "/admin/roles",
  /** A new role, blank or starting as a copy of `fromRoleId` ("Duplicate"). */
  adminRoleNew: (fromRoleId?: string) =>
    fromRoleId ? `/admin/roles/new?from=${encodeURIComponent(fromRoleId)}` : "/admin/roles/new",
  /** A new role opened from the add-account form: once created, it goes back there with the role chosen. */
  adminRoleNewForAccount: () => `/admin/roles/new?returnTo=${ROLE_RETURN_TO_NEW_ACCOUNT}`,
  adminRole: (roleId: string) => `/admin/roles/${roleId}`,
  adminAudit: () => "/admin/audit",

  // API
  api: {
    searchSuggest: (query: string) => `/api/search/suggest?q=${encodeURIComponent(query)}`,
    adminUpload: () => "/api/admin/upload",
    /** POST one rendered picture of a product (a route handler); the sheet saves the set afterwards. */
    adminProductPictures: (productId: string) => `/api/admin/products/${productId}/pictures`,
    stripeWebhook: () => "/api/webhooks/stripe",
    health: () => "/api/health",
  },
} as const;

export const POLICY_SLUGS = ["shipping", "returns", "privacy", "terms"] as const;
export type PolicySlug = (typeof POLICY_SLUGS)[number];

/** Account pages that must stay reachable while signed out. */
export const PUBLIC_ACCOUNT_PATHS = [
  "/account/sign-in",
  "/account/sign-up",
  "/account/forgot-password",
  "/account/reset-password",
] as const;

/**
 * Serialize a listing query into URL search params for /shop, /shop/[category], /collections/[slug] and /search.
 * The inverse (parsing + validation) lives in src/lib/validation/listing.ts.
 * `category` and `collection` are path segments on their own routes and are not serialized here.
 */
export function listingSearchParams(query: ProductListQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.brands?.length) params.set("brands", query.brands.join(","));
  if (query.colors?.length) params.set("colors", query.colors.join(","));
  if (query.sizes?.length) params.set("sizes", query.sizes.join(","));
  if (query.minPrice !== undefined) params.set("min", String(query.minPrice / 100));
  if (query.maxPrice !== undefined) params.set("max", String(query.maxPrice / 100));
  if (query.minRating !== undefined) params.set("rating", String(query.minRating));
  if (query.inStock) params.set("stock", "1");
  if (query.onSale) params.set("sale", "1");
  if (query.sort && query.sort !== "featured") params.set("sort", query.sort);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}
