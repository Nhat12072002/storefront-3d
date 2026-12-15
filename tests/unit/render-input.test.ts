import { describe, expect, it } from "vitest";

import {
  decodeRenderInput,
  encodeRenderInput,
  productRenderInputSchema,
  renderAnchorSchema,
} from "@/components/three/render/render-input";
import { modelDescriptorSchema } from "@/lib/three/model-descriptor";

/**
 * The render page's input. Every still in the catalogue was rendered from inputs of the first
 * shape, so they must keep parsing to exactly what they were; the showcase stills add optional
 * fields (a turn angle, an explode amount, a camera override, parts to locate) that are checked.
 */

const descriptor = modelDescriptorSchema.parse({
  kind: "procedural",
  family: "portable-speaker",
  params: { shape: "pill" },
  colorways: {
    moss: { body: "#4a5a3c", accent: "#a9acb0", soft: "#2e2e30" },
  },
});

/** A catalogue cut-out and a social card, as src/lib/product-pictures.ts plans them. */
const CUTOUT = { descriptor, colorKey: "moss", view: "angle", dimensions: "190 × 65 × 65 mm", width: 1600, height: 1600 };
const SOCIAL = { ...CUTOUT, view: "hero", width: 1200, height: 630, background: "#efebe4", fill: 0.74 };

function parse(input: unknown) {
  return productRenderInputSchema.safeParse(input);
}

describe("existing render inputs", () => {
  it("parse to exactly the input, with no field added", () => {
    for (const input of [CUTOUT, SOCIAL]) {
      const result = parse(input);
      expect(result.success).toBe(true);
      expect(result.data).toEqual(input);
      expect(Object.keys(result.data ?? {}).sort()).toEqual(Object.keys(input).sort());
    }
  });

  it("survive the trip through the query string", () => {
    expect(decodeRenderInput(encodeRenderInput(SOCIAL), productRenderInputSchema)).toEqual(SOCIAL);
  });

  it("are still refused when malformed", () => {
    expect(parse({ ...CUTOUT, view: "top" }).success).toBe(false);
    expect(parse({ ...CUTOUT, width: 32 }).success).toBe(false);
    expect(parse({ ...CUTOUT, background: "white" }).success).toBe(false);
    expect(decodeRenderInput("not-base64-json", productRenderInputSchema)).toBeNull();
    expect(decodeRenderInput(null, productRenderInputSchema)).toBeNull();
  });
});

describe("turn stills", () => {
  const turn = { ...CUTOUT, view: "hero", turn: { theta: 90, elevation: 24 } };

  it("take an angle from the hero heading and an elevation", () => {
    const result = parse(turn);
    expect(result.success).toBe(true);
    expect(result.data?.turn).toEqual({ theta: 90, elevation: 24 });
  });

  it("keep the angle within one turn and the camera off the poles", () => {
    expect(parse({ ...turn, turn: { theta: 360, elevation: 21 } }).success).toBe(true);
    expect(parse({ ...turn, turn: { theta: -5, elevation: 21 } }).success).toBe(false);
    expect(parse({ ...turn, turn: { theta: 365, elevation: 21 } }).success).toBe(false);
    expect(parse({ ...turn, turn: { theta: 90, elevation: 90 } }).success).toBe(false);
    expect(parse({ ...turn, turn: { theta: 90 } }).success).toBe(false);
  });

  it("turn from the hero view only, and set their own camera", () => {
    expect(parse({ ...turn, view: "angle" }).success).toBe(false);
    expect(parse({ ...turn, azimuth: 40 }).success).toBe(false);
    expect(parse({ ...turn, elevation: 10 }).success).toBe(false);
  });
});

describe("anatomy stills", () => {
  const anatomy = {
    ...CUTOUT,
    explode: 1,
    azimuth: 70,
    elevation: 18,
    anchors: ["cushion-right", "driver-right", "headband"],
  };

  it("take an explode amount, a camera override and the parts to locate", () => {
    const result = parse(anatomy);
    expect(result.success).toBe(true);
    expect(result.data).toEqual(anatomy);
  });

  it("explode between assembled and fully apart", () => {
    expect(parse({ ...anatomy, explode: 0 }).success).toBe(true);
    expect(parse({ ...anatomy, explode: 1.2 }).success).toBe(false);
    expect(parse({ ...anatomy, explode: -0.1 }).success).toBe(false);
  });

  it("keep the camera override in range", () => {
    expect(parse({ ...anatomy, azimuth: -400 }).success).toBe(true);
    expect(parse({ ...anatomy, azimuth: 800 }).success).toBe(false);
    expect(parse({ ...anatomy, elevation: 90 }).success).toBe(false);
  });

  it("name at least one part, each by a non-empty name", () => {
    expect(parse({ ...anatomy, anchors: [] }).success).toBe(false);
    expect(parse({ ...anatomy, anchors: [""] }).success).toBe(false);
    expect(parse({ ...anatomy, anchors: Array.from({ length: 33 }, (_, index) => `part-${index}`) }).success).toBe(false);
  });

  it("hand back each part as a point in percent of the still", () => {
    expect(renderAnchorSchema.parse({ part: "driver-right", x: 48.25, y: 51.5 })).toEqual({ part: "driver-right", x: 48.25, y: 51.5 });
    expect(renderAnchorSchema.safeParse({ part: "", x: 1, y: 2 }).success).toBe(false);
  });
});
