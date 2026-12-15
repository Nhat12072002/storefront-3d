/**
 * Input of the development render pages (/render/product, /render/editorial), shared with
 * scripts/render-images.ts. The script serialises one input per image into the `input` query
 * parameter (base64url JSON); the page validates it with the schemas below.
 *
 * Isomorphic: no three.js and no DOM, so Node (the script) and the browser (the pages) share it.
 */
import { z } from "zod";

import { PRODUCT_IMAGE_VIEWS } from "@/lib/product-images";
import { modelDescriptorSchema } from "@/lib/three/model-descriptor";

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const pixelsSchema = z.number().int().min(64).max(4096);
/** Camera heading in degrees (0 = front, 90 = the product's right), unwrapped within two turns. */
const azimuthSchema = z.number().min(-720).max(720);
/** Camera height in degrees above the horizon, short of straight down or up. */
const elevationSchema = z.number().min(-89).max(89);
/** Object names of the model (PartEntry.part in src/lib/three/product-parts.ts). */
const anchorNamesSchema = z.array(z.string().min(1).max(64)).min(1).max(32);

/**
 * One turn's still at an angle (src/components/three/turn/turn-framing.ts): the camera goes round
 * the model's vertical axis `theta` degrees from the view's heading, at `elevation`, framed by the
 * turn framing (posterWeight 0), so it matches the live turn at that angle.
 */
const turnSchema = z.object({
  /** Degrees added to the view's heading (camera azimuth): the committed stills sit at 90, 180, 270. */
  theta: z.number().min(0).max(360),
  elevation: elevationSchema,
});

export const productRenderInputSchema = z
  .object({
    descriptor: modelDescriptorSchema,
    colorKey: z.string().min(1),
    view: z.enum(PRODUCT_IMAGE_VIEWS),
    /** Catalog dimension text, e.g. "190 × 165 × 82 mm". */
    dimensions: z.string().optional(),
    width: pixelsSchema,
    height: pixelsSchema,
    /** Opaque ground colour; omitted renders a transparent cut-out. */
    background: hexColorSchema.optional(),
    /** Overrides how much of the frame the product fills (see ViewPreset.fill). */
    fill: z.number().min(0.1).max(1.2).optional(),
    /** Overrides the view's camera heading, in degrees. */
    azimuth: azimuthSchema.optional(),
    /** Overrides the view's camera height, in degrees. */
    elevation: elevationSchema.optional(),
    /**
     * How far the model is taken apart, 0 (assembled) to 1 (families without layers ignore it). The
     * stage keeps the assembled model's radius, as the live stages do, so the shadow does not soften.
     */
    explode: z.number().min(0).max(1).optional(),
    /** A still of One turn instead of the view's own framing (the view must be "hero"). */
    turn: turnSchema.optional(),
    /**
     * Parts whose position on the still the page hands back with it (percent of the picture), for
     * the numbered dots of a parts drawing. Names the model does not have are left out.
     */
    anchors: anchorNamesSchema.optional(),
  })
  .superRefine((input, context) => {
    if (!input.turn) return;
    if (input.view !== "hero") {
      context.addIssue({
        code: "custom",
        path: ["turn"],
        message: "A turn still is turned from the hero view",
      });
    }
    if (input.azimuth !== undefined || input.elevation !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["turn"],
        message: "A turn still sets its own azimuth and elevation",
      });
    }
  });
export type ProductRenderInput = z.output<typeof productRenderInputSchema>;
/** What the script writes (schema defaults not applied yet). */
export type ProductRenderInputData = z.input<typeof productRenderInputSchema>;

/**
 * A part's position on a rendered still, in percent of its width (x) and height (y) from the top
 * left, as the page hands it back for `anchors`.
 */
export const renderAnchorSchema = z.object({
  part: z.string().min(1),
  x: z.number(),
  y: z.number(),
});
export type RenderAnchor = z.output<typeof renderAnchorSchema>;

/** Query parameter that carries the encoded input. */
export const RENDER_INPUT_PARAM = "input";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

/** JSON → base64url, safe in a query string. */
export function encodeRenderInput(value: unknown): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

/** Decodes and validates an encoded input; null when missing or invalid. */
export function decodeRenderInput<T>(
  encoded: string | null,
  schema: z.ZodType<T>,
): T | null {
  if (!encoded) return null;
  try {
    const result = schema.safeParse(
      JSON.parse(new TextDecoder().decode(fromBase64Url(encoded))),
    );
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
