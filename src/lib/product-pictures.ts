/**
 * The pictures rendered for one product, as a list of stills: shared by scripts/render-images.ts (the
 * asset pipeline) and the admin's picture renderer, so both draw the same views at the same sizes,
 * from the same input, with the same encoder settings. Per product:
 *
 * - every view of the default colour and the front and three-quarter views of each other colour, as
 *   1600×1600 WebP cut-outs whose alpha channel holds the soft contact shadow;
 * - one 1200×630 JPEG social card of the default colour on the stone ground.
 *
 * Isomorphic: no three.js and no DOM, so Node (the script, the server) and the browser share it.
 */
import type { RenderCaptureOptions } from "@/components/three/render/render-capture";
import { productRenderInputSchema, type ProductRenderInput } from "@/components/three/render/render-input";

import { inspectPicture, type PictureFacts } from "./picture-bytes";
import {
  DEFAULT_COLOR_VIEWS,
  OTHER_COLOR_VIEWS,
  PRODUCT_IMAGE_CONTENT_TYPE,
  PRODUCT_IMAGE_SIZE,
  PRODUCT_SOCIAL_IMAGE_BACKGROUND,
  PRODUCT_SOCIAL_IMAGE_CONTENT_TYPE,
  PRODUCT_SOCIAL_IMAGE_SIZE,
  type ProductImageView,
} from "./product-images";
import type { ModelDescriptor } from "./three/model-descriptor";

/** Encoder settings of a cut-out and of the social card. */
export const CUTOUT_CAPTURE = { type: PRODUCT_IMAGE_CONTENT_TYPE, quality: 0.92 } as const satisfies RenderCaptureOptions;
export const SOCIAL_CAPTURE = { type: PRODUCT_SOCIAL_IMAGE_CONTENT_TYPE, quality: 0.9 } as const satisfies RenderCaptureOptions;

/** Encoder settings of the editorial pictures the asset pipeline renders (scripts/render-images.ts). */
export const JPEG_EDITORIAL_CAPTURE = { type: "image/jpeg", quality: 0.9 } as const satisfies RenderCaptureOptions;

/** How much of the social card's height the product fills. */
export const SOCIAL_FILL = 0.74;

/** Id of the social card among a product's slots (a cut-out's id is "<colorKey>-<view>"). */
export const SOCIAL_SLOT_ID = "social";

export type PictureKind = "cutout" | "social";

/**
 * What a stored picture of each kind must be. The upload refuses anything else, and saving a set
 * checks every slot against the rule of its kind. Sizes leave room above the renders seen so far
 * (cut-outs up to ~350 kB, social cards up to ~70 kB).
 */
export const PICTURE_RULES = {
  cutout: { contentType: PRODUCT_IMAGE_CONTENT_TYPE, ...PRODUCT_IMAGE_SIZE, hasAlpha: true, maxBytes: 4 * 1024 * 1024 },
  social: { contentType: PRODUCT_SOCIAL_IMAGE_CONTENT_TYPE, ...PRODUCT_SOCIAL_IMAGE_SIZE, hasAlpha: false, maxBytes: 2 * 1024 * 1024 },
} as const satisfies Record<PictureKind, { contentType: string; width: number; height: number; hasAlpha: boolean; maxBytes: number }>;

/** The largest file any slot accepts. */
export const PICTURE_MAX_BYTES = Math.max(PICTURE_RULES.cutout.maxBytes, PICTURE_RULES.social.maxBytes);

/** One still of a product: what to draw and how to encode it. */
export interface PictureSlot {
  /** "graphite-hero", or "social" for the social card: unique within the product. */
  id: string;
  kind: PictureKind;
  colorKey: string;
  view: ProductImageView;
  /** The render page's input, defaults applied. */
  input: ProductRenderInput;
  capture: RenderCaptureOptions;
}

export interface PicturePlanSource {
  descriptor: ModelDescriptor;
  /** Catalogue dimension text ("190 × 165 × 82 mm"); empty when unknown. */
  dimensions?: string | null;
  /** The colours the product is sold in, the default colour first, each once. */
  colorKeys: readonly string[];
}

/** The id of a cut-out's slot: its colour and view, as its file is named. */
export function cutoutSlotId(colorKey: string, view: ProductImageView): string {
  return `${colorKey}-${view}`;
}

/** The colours in plan order: the default colour first, then the others in the order given, each once. */
export function orderPictureColors(colorKeys: readonly string[], defaultColorKey: string | null | undefined): string[] {
  const unique = [...new Set(colorKeys)];
  if (!defaultColorKey || !unique.includes(defaultColorKey)) return unique;
  return [defaultColorKey, ...unique.filter((key) => key !== defaultColorKey)];
}

/**
 * Every still of a product in gallery order: the default colour's views, the other colours' views,
 * then the social card. Empty when the product has no colour to draw.
 */
export function planProductPictures({ descriptor, dimensions, colorKeys }: PicturePlanSource): PictureSlot[] {
  const colors = [...new Set(colorKeys)];
  const [defaultColorKey] = colors;
  if (!defaultColorKey) return [];
  const size = dimensions ? { dimensions } : {};
  const cutouts = colors.flatMap((colorKey, index) =>
    (index === 0 ? DEFAULT_COLOR_VIEWS : OTHER_COLOR_VIEWS).map(
      (view): PictureSlot => ({
        id: cutoutSlotId(colorKey, view),
        kind: "cutout",
        colorKey,
        view,
        input: productRenderInputSchema.parse({ descriptor, colorKey, view, ...size, ...PRODUCT_IMAGE_SIZE }),
        capture: CUTOUT_CAPTURE,
      }),
    ),
  );
  const social: PictureSlot = {
    id: SOCIAL_SLOT_ID,
    kind: "social",
    colorKey: defaultColorKey,
    view: "hero",
    input: productRenderInputSchema.parse({
      descriptor,
      colorKey: defaultColorKey,
      view: "hero",
      ...size,
      ...PRODUCT_SOCIAL_IMAGE_SIZE,
      background: PRODUCT_SOCIAL_IMAGE_BACKGROUND,
      fill: SOCIAL_FILL,
    }),
    capture: SOCIAL_CAPTURE,
  };
  return [...cutouts, social];
}

const BYTES_PER_MEGABYTE = 1024 * 1024;

const KIND_NAMES: Record<PictureKind, string> = { cutout: "A cut-out", social: "A social card" };

export type PictureFileCheck =
  | { ok: true; kind: PictureKind; facts: PictureFacts }
  | { ok: false; problem: "unreadable" | "mismatch" | "too-large" | "size" | "alpha"; message: string };

/**
 * Whether a file is a picture this store renders, and which kind: a WebP cut-out of 1600 × 1600 with
 * an alpha channel, or a JPEG social card of 1200 × 630, each under its byte limit. The bytes decide;
 * the type the sender declared must agree with them.
 */
export function checkPictureFile(bytes: Uint8Array, declaredType: string | null): PictureFileCheck {
  const facts = inspectPicture(bytes);
  if (!facts) {
    return { ok: false, problem: "unreadable", message: "Send a rendered picture: a WebP cut-out or a JPEG social card." };
  }
  if (declaredType !== facts.contentType) {
    return { ok: false, problem: "mismatch", message: `The file is ${facts.contentType}, not ${declaredType ?? "an untyped file"}.` };
  }
  const kind: PictureKind = facts.contentType === PICTURE_RULES.cutout.contentType ? "cutout" : "social";
  const rule = PICTURE_RULES[kind];
  if (bytes.length > rule.maxBytes) {
    return { ok: false, problem: "too-large", message: `${KIND_NAMES[kind]} must stay under ${rule.maxBytes / BYTES_PER_MEGABYTE} MB.` };
  }
  if (facts.width !== rule.width || facts.height !== rule.height) {
    return {
      ok: false,
      problem: "size",
      message: `${KIND_NAMES[kind]} is ${rule.width} × ${rule.height} pixels; this one is ${facts.width} × ${facts.height}.`,
    };
  }
  if (rule.hasAlpha && !facts.hasAlpha) {
    return { ok: false, problem: "alpha", message: `${KIND_NAMES[kind]} needs its transparent ground (an alpha channel).` };
  }
  return { ok: true, kind, facts };
}
