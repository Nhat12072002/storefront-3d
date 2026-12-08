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

export const productRenderInputSchema = z.object({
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
});
export type ProductRenderInput = z.output<typeof productRenderInputSchema>;
/** What the script writes (schema defaults not applied yet). */
export type ProductRenderInputData = z.input<typeof productRenderInputSchema>;

/** Query parameter that carries the encoded input. */
export const RENDER_INPUT_PARAM = "input";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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
export function decodeRenderInput<T>(encoded: string | null, schema: z.ZodType<T>): T | null {
  if (!encoded) return null;
  try {
    const result = schema.safeParse(JSON.parse(new TextDecoder().decode(fromBase64Url(encoded))));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
