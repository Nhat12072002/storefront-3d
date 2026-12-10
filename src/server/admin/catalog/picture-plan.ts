import "server-only";

import { createHash } from "node:crypto";

import { parseDimensions } from "@/components/three/models/dimensions";
import type { Prisma } from "@/generated/prisma/client";
import { orderPictureColors, planProductPictures, type PictureSlot } from "@/lib/product-pictures";
import { parseModelDescriptor, type ModelDescriptor } from "@/lib/three/model-descriptor";

/**
 * What a product's pictures are drawn from, and the fingerprint of it. The sheet hands the plan to
 * the renderer in the browser; saving the rendered set checks it was drawn from the product as it is
 * now; the sheet compares the fingerprint stored with the pictures to say when they are out of date.
 */

/** Bump when the fingerprint's input changes shape, so every stored set reads as out of date. */
const FINGERPRINT_VERSION = 1;

/** The columns a plan is built from. Variants in the store's order (position, creation, id). */
export interface PicturePlanRow {
  model3d: Prisma.JsonValue;
  dimensions: string;
  variants: ReadonlyArray<{ colorKey: string; isDefault: boolean }>;
}

export interface PicturePlan {
  /** SHA-256 (hex) of the descriptor, the parsed size and the colours the stills are drawn in. */
  fingerprint: string;
  slots: PictureSlot[];
}

/** The colours drawn, as the store picks the default (the flagged variant, else the first): it leads. */
export function pictureColors(variants: PicturePlanRow["variants"]): string[] {
  const hero = variants.find((variant) => variant.isDefault) ?? variants[0];
  return orderPictureColors(
    variants.map((variant) => variant.colorKey),
    hero?.colorKey,
  );
}

/** JSON with every object's keys sorted, so equal content always hashes the same. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, canonical((value as Record<string, unknown>)[key])]),
  );
}

/**
 * Everything that changes the pixels: the model (with only the palettes of the colours drawn), the
 * size the dimension text parses to, the default colour and the set of other colours. Copy edits,
 * prices and the order of the other colours do not count.
 */
export function pictureFingerprint(descriptor: ModelDescriptor, dimensions: string, colorKeys: readonly string[]): string {
  const [defaultColor = null, ...others] = colorKeys;
  const model =
    descriptor.kind === "procedural"
      ? {
          ...descriptor,
          colorways: Object.fromEntries(colorKeys.flatMap((key) => (descriptor.colorways[key] ? [[key, descriptor.colorways[key]]] : []))),
        }
      : descriptor;
  const source = {
    version: FINGERPRINT_VERSION,
    model,
    size: parseDimensions(dimensions),
    defaultColor,
    otherColors: [...others].sort(),
  };
  return createHash("sha256").update(JSON.stringify(canonical(source))).digest("hex");
}

/** The stills to draw and their fingerprint, or null when there is no 3D model or no colour to draw. */
export function buildPicturePlan(row: PicturePlanRow): PicturePlan | null {
  const descriptor = parseModelDescriptor(row.model3d);
  const colorKeys = pictureColors(row.variants);
  if (!descriptor || colorKeys.length === 0) return null;
  return {
    fingerprint: pictureFingerprint(descriptor, row.dimensions, colorKeys),
    slots: planProductPictures({ descriptor, dimensions: row.dimensions, colorKeys }),
  };
}

/**
 * When a write changes what the pictures are drawn from, the pictures the asset pipeline rendered
 * (no stored fingerprint) are stamped with the fingerprint of the product before the write, so the
 * sheet can say they no longer match. A set rendered in the admin already carries its own.
 */
export function stampPicturesBefore(
  product: { picturesFingerprint: string | null; hasPictures: boolean },
  before: PicturePlan | null,
  after: PicturePlan | null,
): { picturesFingerprint: string } | null {
  const isChanged = before?.fingerprint !== after?.fingerprint;
  if (!isChanged || !before || product.picturesFingerprint !== null || !product.hasPictures) return null;
  return { picturesFingerprint: before.fingerprint };
}
