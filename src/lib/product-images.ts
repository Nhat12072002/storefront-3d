/**
 * Product image naming contract.
 *
 * Product photography in this project is rendered from the 3D models by
 * `npm run assets:render` (scripts/render-images.ts). The seed script, the renderer and the
 * UI all derive file locations from the helpers below, so they can never drift apart.
 *
 * Two kinds of file exist per product:
 *
 * 1. Cut-outs — public/images/products/<product-slug>/<colorKey>-<view>.webp
 *    Square WebP with a transparent background and a soft contact shadow baked into the alpha
 *    channel. Because nothing but the product is opaque, the same file sits on any ground
 *    (stone page, surface tile, blueprint band) without a visible box. Always place a cut-out on
 *    a ground of the design system; never on an image or a gradient.
 *
 * 2. Social card — public/images/og/<product-slug>.jpg
 *    Opaque 1200×630 JPEG of the default colour on the stone ground, for Open Graph / JSON-LD,
 *    where transparency is not reliably supported.
 */

/** Camera setups the renderer produces for a product. */
export const PRODUCT_IMAGE_VIEWS = [
  "hero", // front / widest view, product fills the frame
  "angle", // three-quarter view
  "side", // profile
  "detail", // close crop on a material or control (the product may bleed off the frame)
] as const;
export type ProductImageView = (typeof PRODUCT_IMAGE_VIEWS)[number];

/** Views rendered for the default colour (all) and for every other colour (a subset). */
export const DEFAULT_COLOR_VIEWS: readonly ProductImageView[] = PRODUCT_IMAGE_VIEWS;
export const OTHER_COLOR_VIEWS: readonly ProductImageView[] = ["hero", "angle"];

/** Pixel size of every rendered product cut-out (square, so wide and tall products share one frame). */
export const PRODUCT_IMAGE_SIZE = { width: 1600, height: 1600 } as const;

/** File extension of product cut-outs. */
export const PRODUCT_IMAGE_EXTENSION = "webp";

/** Public URL of a rendered product cut-out. */
export function productImagePath(productSlug: string, colorKey: string, view: ProductImageView): string {
  return `/images/products/${productSlug}/${colorKey}-${view}.${PRODUCT_IMAGE_EXTENSION}`;
}

const VIEW_ALT_SUFFIX: Record<ProductImageView, string> = {
  hero: "front view",
  angle: "three-quarter view",
  side: "side view",
  detail: "detail",
};

/** Descriptive alt text for a rendered product image. */
export function productImageAlt(productName: string, colorName: string, view: ProductImageView): string {
  return `${productName} in ${colorName}, ${VIEW_ALT_SUFFIX[view]}`;
}

/** Pixel size of the opaque social card rendered for every product. */
export const PRODUCT_SOCIAL_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/** Ground colour of the social card (the page background of the design system). */
export const PRODUCT_SOCIAL_IMAGE_BACKGROUND = "#dfdedb";

/** Public URL of a product's social card (default colour, opaque). */
export function productSocialImagePath(productSlug: string): string {
  return `/images/og/${productSlug}.jpg`;
}
