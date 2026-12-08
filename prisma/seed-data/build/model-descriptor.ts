/**
 * Product.model3d for an authored product: the procedural family and params from the catalog plan,
 * plus one material palette per colour the product is sold in.
 *
 * The body colour of each palette is the swatch of its colour key (prisma/seed-data/colors.ts), so the
 * swatch a shopper clicks and the object the 3D view draws cannot disagree. Accent, soft and detail
 * come from the authored colourway. The result is run through modelDescriptorSchema, so it carries the
 * schema defaults and is exactly what parseModelDescriptor returns for the stored JSON.
 */
import type { z } from "zod";

import {
  colorwaySchema,
  modelDescriptorSchema,
  type ModelDescriptorInput,
  type ProceduralDescriptor,
} from "@/lib/three/model-descriptor";

import { COLORS } from "../colors";
import type { SeedColorway, SeedProduct } from "../products/types";

type ColorwayInput = z.input<typeof colorwaySchema>;

function toColorwayInput(colorway: SeedColorway): ColorwayInput {
  const [accent, accentFinish] = colorway.accent;
  const [soft, softFinish] = colorway.soft;
  return {
    body: COLORS[colorway.key].hex,
    bodyFinish: colorway.bodyFinish,
    accent,
    accentFinish,
    soft,
    softFinish,
    ...(colorway.detail !== undefined && { detail: colorway.detail }),
  };
}

/** The descriptor before defaults: what an author could have written by hand. */
export function buildModelDescriptorInput(product: SeedProduct): ModelDescriptorInput {
  const colorways = Object.fromEntries(
    product.colorways.map((colorway) => [colorway.key, toColorwayInput(colorway)]),
  );
  return { kind: "procedural", ...product.model, colorways };
}

/**
 * Validated procedural descriptor for a product. Throws with the product slug and the schema's
 * complaint when the authored data does not fit the contract, so a typo stops the seed instead of
 * shipping a product whose 3D view silently falls back to images.
 */
export function buildModelDescriptor(product: SeedProduct): ProceduralDescriptor {
  const result = modelDescriptorSchema.safeParse(buildModelDescriptorInput(product));
  if (!result.success) {
    throw new Error(`Product "${product.slug}" has an invalid 3D descriptor: ${result.error.message}`);
  }
  const descriptor = result.data;
  if (descriptor.kind !== "procedural") {
    throw new Error(`Product "${product.slug}" must use a procedural 3D family, not "${descriptor.kind}".`);
  }
  return descriptor;
}
