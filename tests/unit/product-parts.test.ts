import { describe, expect, it } from "vitest";

import { hasProductParts, productParts, type ProductPartsInput } from "@/lib/three/product-parts";

import { buildModelDescriptor } from "../../prisma/seed-data/build/model-descriptor";
import { SEED_PRODUCTS } from "../../prisma/seed-data/products";

/**
 * The parts lists of the Anatomy sections and the viewer: names in drawing order and notes quoted
 * from the catalogue (a clause of the materials line, or a spec value), never written by hand.
 */

const SEEDED = SEED_PRODUCTS.map((product) => {
  const descriptor = buildModelDescriptor(product);
  const input: ProductPartsInput = { family: descriptor.family, specs: product.specs, materials: product.materials };
  return { slug: product.slug, input };
});

function seeded(slug: string): ProductPartsInput {
  const found = SEEDED.find((product) => product.slug === slug);
  if (!found) throw new Error(`No seeded product ${slug}`);
  return found.input;
}

const OVER_EAR = SEEDED.filter((product) => product.input.family === "over-ear");

describe("productParts for over-ear headphones", () => {
  it("covers the six seeded over-ear products", () => {
    expect(OVER_EAR.map((product) => product.slug).sort()).toEqual(
      ["calder-drift", "halde-atelier", "okuri-kumo", "sotto-one", "sotto-one-open", "sotto-studio"].sort(),
    );
  });

  it.each(OVER_EAR)("resolves the driver from the specs and lists at least four parts for $slug", ({ input }) => {
    const entries = productParts(input);
    expect(entries.length).toBeGreaterThanOrEqual(4);
    const driver = entries.find((entry) => entry.part === "driver-right");
    expect(driver?.note).toBe(input.specs.find((spec) => spec.label === "Driver")?.value);
    expect(driver?.note).toMatch(/mm dynamic/);
  });

  it("quotes the Calder Drift's catalogue exactly", () => {
    expect(productParts(seeded("calder-drift")).map(({ name, note }) => [name, note])).toEqual([
      ["Ear cushion", "Woven fabric over foam"],
      ["Baffle", null],
      ["Driver", "35 mm dynamic"],
      ["Cup", "Recycled polycarbonate cups"],
      ["Cap", null],
      ["Yoke", "Aluminium ring yokes"],
      ["Headband", null],
    ]);
  });

  it("names the right cup's layers, outside in, then what holds the cups", () => {
    expect(productParts(seeded("calder-drift")).map((entry) => entry.part)).toEqual([
      "cushion-right",
      "baffle-right",
      "driver-right",
      "housing-right",
      "cap-right",
      "yoke-right",
      "headband",
    ]);
  });

  it("takes the first matching clause of the materials line and capitalises it", () => {
    const entries = productParts(seeded("sotto-one"));
    expect(entries.find((entry) => entry.name === "Cup")?.note).toBe("Anodised aluminium cups and yokes");
    expect(entries.find((entry) => entry.name === "Yoke")?.note).toBe("Anodised aluminium cups and yokes");
    expect(entries.find((entry) => entry.name === "Headband")?.note).toBe("Stainless steel headband core");
    expect(entries.find((entry) => entry.name === "Ear cushion")?.note).toBe(
      "Memory-foam cushions in lambskin leather or woven fabric",
    );
  });

  it("marks the parts hidden while the cup is closed", () => {
    const opening = productParts(seeded("calder-drift")).filter((entry) => entry.opens);
    expect(opening.map((entry) => entry.part)).toEqual(["baffle-right", "driver-right"]);
  });
});

describe("productParts for turntables", () => {
  it("quotes the Okuri TT-1's spec sheet", () => {
    expect(productParts(seeded("okuri-tt1")).map(({ part, name, note }) => [part, name, note])).toEqual([
      ["platter", "Platter", "Aluminium, 1.6 kg, with felt mat"],
      ["tonearm", "Arm", "9 in straight aluminium arm"],
      ["motor", "Motor", "Belt, AC synchronous motor"],
      ["controls", "Speed control", "33⅓ and 45 rpm, switched electronically"],
      ["plinth", "Plinth", "Solid walnut, or MDF lacquered black or white"],
      ["feet", "Feet", "Adjustable, with rubber dampers"],
    ]);
  });

  it("gives every turntable part a heading and a height to be seen from", () => {
    for (const entry of productParts(seeded("okuri-tt1"))) {
      expect(entry.azimuth, entry.part).toEqual(expect.any(Number));
      expect(entry.elevation, entry.part).toEqual(expect.any(Number));
    }
  });
});

describe("productParts filters", () => {
  it("keeps only the parts the model has with `names`", () => {
    const names = new Set(["platter", "plinth", "feet"]);
    expect(productParts(seeded("okuri-tt1"), { names }).map((entry) => entry.part)).toEqual(["platter", "plinth", "feet"]);
  });

  it("drops the parts without a note with `requireNote`", () => {
    expect(productParts(seeded("calder-drift"), { requireNote: true }).map((entry) => entry.name)).toEqual([
      "Ear cushion",
      "Driver",
      "Cup",
      "Yoke",
    ]);
  });

  it("combines both filters", () => {
    const names = new Set(["driver-right", "baffle-right", "headband"]);
    expect(productParts(seeded("calder-drift"), { names, requireNote: true }).map((entry) => entry.name)).toEqual(["Driver"]);
  });

  it("drops a spec note the admin removed, and keeps the part's name", () => {
    const input = seeded("calder-drift");
    const withoutDriver = { ...input, specs: input.specs.filter((spec) => spec.label !== "Driver") };
    expect(productParts(withoutDriver).find((entry) => entry.part === "driver-right")?.note).toBeNull();
  });

  it("lists nothing for families without a parts table", () => {
    expect(hasProductParts("soundbar")).toBe(false);
    expect(productParts({ family: "soundbar", specs: [], materials: "Aluminium, fabric" })).toEqual([]);
    expect(hasProductParts("over-ear")).toBe(true);
    expect(hasProductParts("turntable")).toBe(true);
  });
});
