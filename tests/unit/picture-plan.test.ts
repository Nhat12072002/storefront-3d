import { describe, expect, it } from "vitest";

import type { Prisma } from "@/generated/prisma/client";
import { SHA256_HEX_LENGTH } from "@/lib/product-images";
import type { ModelDescriptor } from "@/lib/three/model-descriptor";
import {
  buildPicturePlan,
  pictureColors,
  pictureFingerprint,
  stampPicturesBefore,
  type PicturePlanRow,
} from "@/server/admin/catalog/picture-plan";

const COLORWAY = { body: "#2e2e30", accent: "#a9acb0", soft: "#2e2e30" };

function model(params: Prisma.JsonObject = {}, colorways: Prisma.JsonObject = { ink: COLORWAY, stone: COLORWAY }): Prisma.JsonObject {
  return { kind: "procedural", family: "over-ear", params, colorways };
}

function row(overrides: Partial<PicturePlanRow> = {}): PicturePlanRow {
  return {
    model3d: model(),
    dimensions: "190 × 165 × 82 mm",
    variants: [
      { colorKey: "ink", isDefault: true },
      { colorKey: "stone", isDefault: false },
    ],
    ...overrides,
  };
}

function fingerprintOf(overrides: Partial<PicturePlanRow> = {}): string | undefined {
  return buildPicturePlan(row(overrides))?.fingerprint;
}

describe("picture plan", () => {
  it("draws the flagged default colour first, else the first variant's", () => {
    expect(pictureColors([{ colorKey: "ink", isDefault: false }, { colorKey: "stone", isDefault: true }])).toEqual(["stone", "ink"]);
    expect(pictureColors([{ colorKey: "ink", isDefault: false }, { colorKey: "ink", isDefault: false }])).toEqual(["ink"]);
    expect(pictureColors([])).toEqual([]);
  });

  it("builds the stills and a SHA-256 fingerprint, or nothing without a model or a colour", () => {
    const plan = buildPicturePlan(row());
    expect(plan?.slots).toHaveLength(4 + 2 + 1);
    expect(plan?.fingerprint).toMatch(new RegExp(`^[0-9a-f]{${SHA256_HEX_LENGTH}}$`));
    expect(buildPicturePlan(row({ model3d: null }))).toBeNull();
    expect(buildPicturePlan(row({ model3d: { kind: "procedural", family: "teapot" } }))).toBeNull();
    expect(buildPicturePlan(row({ variants: [] }))).toBeNull();
  });

  it("keeps the fingerprint through key order, written defaults, copy and the order of other colours", () => {
    const base = fingerprintOf();
    expect(fingerprintOf({ model3d: { colorways: { stone: COLORWAY, ink: COLORWAY }, params: {}, family: "over-ear", kind: "procedural" } })).toBe(base);
    expect(fingerprintOf({ model3d: model({ cupShape: "oval", wired: false }) })).toBe(base);
    expect(fingerprintOf({ dimensions: "190 x 165 x 82 mm" })).toBe(base);
    // A palette of a colour that is not sold is not drawn.
    expect(fingerprintOf({ model3d: model({}, { ink: COLORWAY, stone: COLORWAY, sand: { ...COLORWAY, body: "#d8cbb0" } }) })).toBe(base);

    const three = [
      { colorKey: "ink", isDefault: true },
      { colorKey: "stone", isDefault: false },
      { colorKey: "sand", isDefault: false },
    ];
    const colorways = { ink: COLORWAY, stone: COLORWAY, sand: COLORWAY };
    expect(fingerprintOf({ model3d: model({}, colorways), variants: three })).toBe(
      fingerprintOf({ model3d: model({}, colorways), variants: [three[0], three[2], three[1]] }),
    );
  });

  it("changes the fingerprint with the shape, a palette, the size, the default colour or the colours sold", () => {
    const base = fingerprintOf();
    const changed = [
      fingerprintOf({ model3d: model({ cupShape: "round" }) }),
      fingerprintOf({ model3d: { ...model(), family: "earbuds" } }),
      fingerprintOf({ model3d: model({}, { ink: { ...COLORWAY, body: "#101010" }, stone: COLORWAY }) }),
      fingerprintOf({ dimensions: "200 × 165 × 82 mm" }),
      fingerprintOf({ variants: [{ colorKey: "ink", isDefault: false }, { colorKey: "stone", isDefault: true }] }),
      fingerprintOf({ variants: [{ colorKey: "ink", isDefault: true }] }),
    ];
    expect(new Set([base, ...changed]).size).toBe(changed.length + 1);
  });

  it("hashes the same descriptor the same way from either side", () => {
    const descriptor = buildPicturePlan(row())?.slots[0]?.input.descriptor as ModelDescriptor;
    expect(pictureFingerprint(descriptor, "190 × 165 × 82 mm", ["ink", "stone"])).toBe(fingerprintOf());
  });
});

describe("stampPicturesBefore", () => {
  const before = buildPicturePlan(row());
  const after = buildPicturePlan(row({ model3d: model({ cupShape: "round" }) }));

  it("stamps seeded pictures with the plan they were drawn from when the plan changes", () => {
    expect(stampPicturesBefore({ picturesFingerprint: null, hasPictures: true }, before, after)).toEqual({
      picturesFingerprint: before?.fingerprint,
    });
  });

  it("leaves alone a set that carries its own fingerprint, a product without pictures, and an unchanged plan", () => {
    expect(stampPicturesBefore({ picturesFingerprint: "saved", hasPictures: true }, before, after)).toBeNull();
    expect(stampPicturesBefore({ picturesFingerprint: null, hasPictures: false }, before, after)).toBeNull();
    expect(stampPicturesBefore({ picturesFingerprint: null, hasPictures: true }, before, before)).toBeNull();
    expect(stampPicturesBefore({ picturesFingerprint: null, hasPictures: true }, null, after)).toBeNull();
  });
});
