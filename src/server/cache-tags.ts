/**
 * Cache tag registry for `'use cache'` reads (see docs/NEXT16-NOTES.md §2 and §4).
 *
 * Reads call `cacheTag(...)` with these values; mutations expire them:
 *   - inside a Server Action:  updateTag(tag)                (read-your-own-writes)
 *   - inside a Route Handler:  revalidateTag(tag, "max")     (webhooks, uploads)
 * Tags are stored in plain text — never put emails, tokens or other personal data in a tag.
 */
export const CacheTags = {
  /** Every cached product list (shop, search, home rails, related, facets). */
  products: "products",
  /** One product detail page. */
  product: (productSlug: string) => `product:${productSlug}`,
  categories: "categories",
  brands: "brands",
  collections: "collections",
  collection: (collectionSlug: string) => `collection:${collectionSlug}`,
  /** Reviews + rating summary of one product. */
  reviews: (productId: string) => `reviews:${productId}`,
  shippingMethods: "shipping-methods",
  /**
   * Cached aggregates over orders (admin dashboard metrics, sales charts). Every order write expires
   * it: placing an order, payment webhooks and status transitions. Per-customer order reads are
   * request-time data and are never cached, so they carry no tag.
   */
  orders: "orders",
  /** The store's saved appearance (Settings, Appearance): read by the root layout on every page. */
  appearance: "appearance",
  /** The seasonal effects (Settings, Seasonal effects): read by the store's layout on every page. */
  seasons: "seasons",
} as const;

/** Tags to expire when a product (or its variants, stock, images, reviews) changes. */
export function productTags(productSlug: string): string[] {
  return [CacheTags.products, CacheTags.product(productSlug)];
}
