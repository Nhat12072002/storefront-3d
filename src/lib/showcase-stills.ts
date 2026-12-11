import { PRODUCT_IMAGE_EXTENSION, productImagePath } from "@/lib/product-images";

/**
 * Still naming contract for the home showcase (src/config/showcase.ts).
 *
 * The renderer (`npm run assets:render -- --kind turn,anatomy`) writes these files and the
 * sections read them, both through the helpers below, so the two can never drift apart:
 *
 * 1. Turn stills — public/images/turn/<product-slug>/<colorKey>-<θ>.webp, θ in three digits.
 *    One turn's views at θ 090, 180 and 270, framed by the same turn pose as the live canvas.
 *    θ 000 is no new file: it is the product's hero cut-out, because the turn starts and ends on
 *    exactly the picture the rest of the store shows.
 *
 * 2. Anatomy stills — public/images/anatomy/<product-slug>/<colorKey>.webp, the product exploded,
 *    beside <colorKey>.json, where the renderer leaves the projected position of each numbered part.
 *
 * Both are square 1600 px cut-outs like the product pictures (src/lib/product-images.ts), so they
 * sit on any ground. A file can be missing (stills are rendered while the store runs): check with
 * publicFileExists and fall back as the section describes.
 *
 * Pure path functions with no file access, so the render script, the tests and client code can
 * use them too.
 */

/** Angles of the turn that have a still, in degrees from the hero heading. */
export const TURN_STILL_THETAS = [0, 90, 180, 270] as const;

const FULL_TURN = 360;
const THETA_DIGITS = 3;

/** Whole degrees wrapped into 0..359: 360 is the turn's end and shows the same picture as 0. */
function wrapTheta(theta: number): number {
  const whole = Math.round(theta);
  return ((whole % FULL_TURN) + FULL_TURN) % FULL_TURN;
}

/** Public URL of the still of a product turned `theta` degrees from its hero heading. */
export function turnStillPath(productSlug: string, colorKey: string, theta: number): string {
  const angle = wrapTheta(theta);
  if (angle === 0) return productImagePath(productSlug, colorKey, "hero");
  return `/images/turn/${productSlug}/${colorKey}-${String(angle).padStart(THETA_DIGITS, "0")}.${PRODUCT_IMAGE_EXTENSION}`;
}

/** Public URL of the exploded still of a product. */
export function anatomyStillPath(productSlug: string, colorKey: string): string {
  return `/images/anatomy/${productSlug}/${colorKey}.${PRODUCT_IMAGE_EXTENSION}`;
}

/** Public URL of the part positions rendered with the exploded still (`anatomyStillPath`). */
export function anatomyDotsPath(productSlug: string, colorKey: string): string {
  return `/images/anatomy/${productSlug}/${colorKey}.json`;
}
