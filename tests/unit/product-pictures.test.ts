import { describe, expect, it } from "vitest";

import {
  isStoredPicturePath,
  parseStoredPictureName,
  productImagePath,
  productImageView,
  storedPicturesPrefix,
  storedProductImagePath,
  storedSocialImagePath,
} from "@/lib/product-images";
import {
  checkPictureFile,
  CUTOUT_CAPTURE,
  orderPictureColors,
  PICTURE_RULES,
  planProductPictures,
  SOCIAL_CAPTURE,
  SOCIAL_SLOT_ID,
} from "@/lib/product-pictures";
import { modelDescriptorSchema } from "@/lib/three/model-descriptor";

import { jpeg, publicFile, RENDERED, webpExtended, webpLossy } from "../support/picture-files";

const HASH = "ab".repeat(32);
const PRODUCT_ID = "cproductpictures0000000000";

const descriptor = modelDescriptorSchema.parse({
  kind: "procedural",
  family: "portable-speaker",
  params: { shape: "pill" },
  colorways: {
    moss: { body: "#4a5a3c", accent: "#a9acb0", soft: "#2e2e30" },
    clay: { body: "#b06a4f", accent: "#a9acb0", soft: "#2e2e30" },
  },
});

describe("picture names", () => {
  it("names a stored picture by product, colour, view and content hash", () => {
    expect(storedProductImagePath(PRODUCT_ID, "moss", "angle", HASH)).toBe(`/media/products/${PRODUCT_ID}/moss-angle.${HASH}.webp`);
    expect(storedSocialImagePath(PRODUCT_ID, HASH)).toBe(`/media/products/${PRODUCT_ID}/social.${HASH}.jpg`);
    expect(storedProductImagePath(PRODUCT_ID, "moss", "angle", HASH).startsWith(storedPicturesPrefix(PRODUCT_ID))).toBe(true);
  });

  it("parses a stored name back, and nothing that is not one", () => {
    expect(parseStoredPictureName(`moss-angle.${HASH}.webp`)).toEqual({ label: "moss-angle", sha256: HASH, extension: "webp" });
    expect(parseStoredPictureName(`social.${HASH}.jpg`)).toEqual({ label: "social", sha256: HASH, extension: "jpg" });
    expect(parseStoredPictureName("moss-angle.webp")).toBeNull();
    expect(parseStoredPictureName(`moss-angle.${HASH.toUpperCase()}.webp`)).toBeNull();
    expect(parseStoredPictureName(`moss-angle.${HASH.slice(1)}.webp`)).toBeNull();
    expect(parseStoredPictureName(`moss-angle.${HASH}.png`)).toBeNull();
    expect(parseStoredPictureName(`../moss.${HASH}.webp`)).toBeNull();
    expect(parseStoredPictureName(`Moss.${HASH}.webp`)).toBeNull();
  });

  it("tells stored pictures from the files under /public", () => {
    expect(isStoredPicturePath(storedSocialImagePath(PRODUCT_ID, HASH))).toBe(true);
    expect(isStoredPicturePath(productImagePath("calder-can", "moss", "hero"))).toBe(false);
    expect(isStoredPicturePath("/media/productsfake/x.webp")).toBe(false);
  });

  it("reads the view of a cut-out under either naming, only for its own colour", () => {
    expect(productImageView({ url: productImagePath("calder-can", "moss", "side"), colorKey: "moss" })).toBe("side");
    expect(productImageView({ url: storedProductImagePath(PRODUCT_ID, "moss", "detail", HASH), colorKey: "moss" })).toBe("detail");
    expect(productImageView({ url: storedProductImagePath(PRODUCT_ID, "sea-glass", "hero", HASH), colorKey: "sea-glass" })).toBe("hero");
    expect(productImageView({ url: productImagePath("calder-can", "moss", "side"), colorKey: "clay" })).toBeNull();
    expect(productImageView({ url: productImagePath("calder-can", "moss", "side"), colorKey: null })).toBeNull();
    expect(productImageView({ url: "/images/products/calder-can/moss-top.webp", colorKey: "moss" })).toBeNull();
    expect(productImageView({ url: storedSocialImagePath(PRODUCT_ID, HASH), colorKey: "moss" })).toBeNull();
  });
});

describe("planProductPictures", () => {
  it("draws every view of the default colour, two of each other colour, then the social card", () => {
    const slots = planProductPictures({ descriptor, dimensions: "180 × 72 × 72 mm", colorKeys: ["moss", "clay"] });
    expect(slots.map((slot) => slot.id)).toEqual([
      "moss-hero",
      "moss-angle",
      "moss-side",
      "moss-detail",
      "clay-hero",
      "clay-angle",
      SOCIAL_SLOT_ID,
    ]);
    const [hero] = slots;
    expect(hero).toMatchObject({ kind: "cutout", colorKey: "moss", view: "hero", capture: CUTOUT_CAPTURE });
    expect(hero?.input).toMatchObject({ colorKey: "moss", view: "hero", width: 1600, height: 1600, dimensions: "180 × 72 × 72 mm" });
    expect(hero?.input.background).toBeUndefined();
    const social = slots.at(-1);
    expect(social).toMatchObject({ kind: "social", colorKey: "moss", view: "hero", capture: SOCIAL_CAPTURE });
    expect(social?.input).toMatchObject({ width: 1200, height: 630, background: "#dfdedb", fill: 0.74 });
  });

  it("applies the descriptor's defaults, leaves out an unknown size, and draws a colour once", () => {
    const slots = planProductPictures({ descriptor, dimensions: "", colorKeys: ["clay", "clay"] });
    expect(slots.map((slot) => slot.id)).toEqual(["clay-hero", "clay-angle", "clay-side", "clay-detail", SOCIAL_SLOT_ID]);
    const input = slots[0]?.input;
    expect(input && "dimensions" in input).toBe(false);
    expect(input?.descriptor).toMatchObject({ kind: "procedural", params: { shape: "pill", strap: true } });
  });

  it("has nothing to draw without a colour", () => {
    expect(planProductPictures({ descriptor, colorKeys: [] })).toEqual([]);
  });

  it("puts the default colour first", () => {
    expect(orderPictureColors(["clay", "moss", "clay"], "moss")).toEqual(["moss", "clay"]);
    expect(orderPictureColors(["clay", "moss"], "ink")).toEqual(["clay", "moss"]);
    expect(orderPictureColors(["clay", "moss"], null)).toEqual(["clay", "moss"]);
  });
});

describe("checkPictureFile", () => {
  it("takes a rendered cut-out and a rendered social card", () => {
    expect(checkPictureFile(publicFile(RENDERED.cutout), "image/webp")).toMatchObject({ ok: true, kind: "cutout" });
    expect(checkPictureFile(publicFile(RENDERED.social), "image/jpeg")).toMatchObject({ ok: true, kind: "social" });
  });

  it("refuses a file that is not what its type says", () => {
    expect(checkPictureFile(publicFile(RENDERED.cutout), "image/jpeg")).toMatchObject({ ok: false, problem: "mismatch" });
    expect(checkPictureFile(publicFile(RENDERED.social), null)).toMatchObject({ ok: false, problem: "mismatch" });
    expect(checkPictureFile(new TextEncoder().encode("GIF89a"), "image/webp")).toMatchObject({ ok: false, problem: "unreadable" });
  });

  it("refuses the wrong size, a cut-out without its transparent ground, and a file past its limit", () => {
    expect(checkPictureFile(webpExtended(1200, 1200, true), "image/webp")).toMatchObject({
      ok: false,
      problem: "size",
      message: "A cut-out is 1600 × 1600 pixels; this one is 1200 × 1200.",
    });
    expect(checkPictureFile(jpeg(1600, 1600), "image/jpeg")).toMatchObject({ ok: false, problem: "size" });
    expect(checkPictureFile(webpLossy(1600, 1600), "image/webp")).toMatchObject({ ok: false, problem: "alpha" });
    expect(checkPictureFile(webpExtended(1600, 1600, false), "image/webp")).toMatchObject({ ok: false, problem: "alpha" });

    const oversized = new Uint8Array(PICTURE_RULES.social.maxBytes + 1);
    oversized.set(jpeg(1200, 630));
    expect(checkPictureFile(oversized, "image/jpeg")).toMatchObject({ ok: false, problem: "too-large" });
  });
});
