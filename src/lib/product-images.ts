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
 *
 * Staff can also render a product's pictures from its sheet in the admin, with the same pipeline
 * (src/lib/product-pictures.ts). Those are stored in the database (ProductMedia) and served by
 * /media/products/<productId>/<name>.<sha256>.<ext>: the same two kinds of file, named by the same
 * colour and view, with the SHA-256 of the bytes in the name so the URL can be cached for good.
 * Read a picture's view with productImageView, which knows both namings.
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

/** Extension of the social card. */
export const PRODUCT_SOCIAL_IMAGE_EXTENSION = "jpg";

/** MIME types of the two kinds of file. */
export const PRODUCT_IMAGE_CONTENT_TYPE = "image/webp";
export const PRODUCT_SOCIAL_IMAGE_CONTENT_TYPE = "image/jpeg";

/** Where the store serves the pictures rendered in the admin (src/app/media/products). */
export const STORED_PICTURES_PATH = "/media/products";

/** Name of a stored social card, in place of the colour and view of a cut-out. */
const SOCIAL_PICTURE_LABEL = "social";

/** Length of a SHA-256 written in lowercase hex: the content hash in a stored picture's name. */
export const SHA256_HEX_LENGTH = 64;

/** "graphite-hero.<hash>.webp": a label of slug characters, the content hash, the extension. */
const STORED_PICTURE_NAME = new RegExp(`^([a-z0-9]+(?:-[a-z0-9]+)*)\\.([0-9a-f]{${SHA256_HEX_LENGTH}})\\.(webp|jpg)$`);
/** "graphite-hero.webp" (the asset pipeline) or "graphite-hero.<hash>.webp" (rendered in the admin). */
const CUTOUT_NAME = new RegExp(`^(.+)-([a-z]+)(?:\\.[0-9a-f]{${SHA256_HEX_LENGTH}})?\\.webp$`);

export interface StoredPictureName {
  /** The colour and view of a cut-out ("graphite-hero"), or "social". */
  label: string;
  sha256: string;
  extension: "webp" | "jpg";
}

/** The parts of a stored picture's file name, or null when it is not one. */
export function parseStoredPictureName(fileName: string): StoredPictureName | null {
  const match = STORED_PICTURE_NAME.exec(fileName);
  if (!match) return null;
  const [, label, sha256, extension] = match;
  return { label, sha256, extension: extension === "webp" ? "webp" : "jpg" };
}

/** Site path of a stored cut-out: /media/products/<productId>/<colorKey>-<view>.<sha256>.webp */
export function storedProductImagePath(productId: string, colorKey: string, view: ProductImageView, sha256: string): string {
  return `${STORED_PICTURES_PATH}/${productId}/${colorKey}-${view}.${sha256}.${PRODUCT_IMAGE_EXTENSION}`;
}

/** Site path of a stored social card: /media/products/<productId>/social.<sha256>.jpg */
export function storedSocialImagePath(productId: string, sha256: string): string {
  return `${STORED_PICTURES_PATH}/${productId}/${SOCIAL_PICTURE_LABEL}.${sha256}.${PRODUCT_SOCIAL_IMAGE_EXTENSION}`;
}

/** A picture the database holds (rendered in the admin), rather than a file under /public. */
export function isStoredPicturePath(sitePath: string): boolean {
  return sitePath.startsWith(`${STORED_PICTURES_PATH}/`);
}

/** The start of the path of every stored picture of one product. */
export function storedPicturesPrefix(productId: string): string {
  return `${STORED_PICTURES_PATH}/${productId}/`;
}

function isProductImageView(value: string): value is ProductImageView {
  return (PRODUCT_IMAGE_VIEWS as readonly string[]).includes(value);
}

/**
 * The rendered view a picture shows, read from its file name, or null for a picture that is not a
 * rendered cut-out of its colour (one uploaded by hand, one that applies to every colour). Both
 * namings count: the asset pipeline's and the admin's.
 */
export function productImageView(image: { url: string; colorKey: string | null }): ProductImageView | null {
  if (!image.colorKey) return null;
  const match = CUTOUT_NAME.exec(image.url.slice(image.url.lastIndexOf("/") + 1));
  if (!match) return null;
  const [, colorKey, view] = match;
  return colorKey === image.colorKey && isProductImageView(view) ? view : null;
}
