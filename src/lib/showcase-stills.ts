import { z } from "zod";

import { PRODUCT_IMAGE_EXTENSION, productImagePath, type ProductImageView } from "@/lib/product-images";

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
 * use them too. The server reads a dots file with readAnatomyDots (src/lib/anatomy-dots.ts).
 */

/** Largest file a showcase still may be (spec 4.1); the renderer lowers the quality to fit. */
export const SHOWCASE_STILL_MAX_BYTES = 120_000;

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

/**
 * The camera of the anatomy stills: the over-ear angle view's lens and fill, turned toward the
 * front so the right cup's layers spread across the picture side by side instead of stacking
 * toward the camera, fully apart. Anatomy's live scrub ends on the same heading and height, so the
 * still is its last frame (cropped square, where the live plate is 16:10).
 */
export const ANATOMY_STILL_VIEW = {
  view: "angle",
  azimuth: 30,
  elevation: 14,
  explode: 1,
} as const satisfies { view: ProductImageView; azimuth: number; elevation: number; explode: number };

/** One numbered dot: a part (PartEntry.part) and where it falls on the still, in percent. */
export const anatomyDotSchema = z.object({
  part: z.string().min(1),
  /** Percent of the picture's width from its left edge. */
  x: z.number().min(0).max(100),
  /** Percent of the picture's height from its top edge. */
  y: z.number().min(0).max(100),
});
export type AnatomyDot = z.output<typeof anatomyDotSchema>;

/**
 * The file beside an anatomy still (anatomyDotsPath): the pose it was rendered at and the dots of
 * the parts the model has, in drawing order. A part that falls outside the picture is left out.
 */
export const anatomyDotsSchema = z.object({
  azimuth: z.number(),
  elevation: z.number(),
  explode: z.number().min(0).max(1),
  dots: z.array(anatomyDotSchema),
});
export type AnatomyDots = z.output<typeof anatomyDotsSchema>;

/** A dots file's contents, or null when it is not one. */
export function parseAnatomyDots(value: unknown): AnatomyDots | null {
  const result = anatomyDotsSchema.safeParse(value);
  return result.success ? result.data : null;
}
