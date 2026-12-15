import { describe, expect, it } from "vitest";

import { finishTextureRecipes } from "@/components/three/materials/finish-textures";
import { texturePlan } from "@/components/three/materials/texture-plan";
import { WORKER_RECIPES } from "@/components/three/materials/texture-registry";
import type { ModelDescriptor, ProceduralDescriptor } from "@/lib/three/model-descriptor";

import { buildModelDescriptor } from "../../prisma/seed-data/build/model-descriptor";
import { SEED_PRODUCTS } from "../../prisma/seed-data/products";

/**
 * A texture plan names the worker recipes a model builds as it mounts, so the worker can build
 * them first. Every seeded product in every colourway is planned here; whether the plans cover
 * everything a model really builds is checked in the browser, where the texture cache warns about
 * any worker recipe built on the main thread.
 */

const SEEDED = SEED_PRODUCTS.map((product) => ({ slug: product.slug, descriptor: buildModelDescriptor(product) as ProceduralDescriptor }));

function seeded(slug: string): ProceduralDescriptor {
  const found = SEEDED.find((product) => product.slug === slug);
  if (!found) throw new Error(`No seeded product ${slug}`);
  return found.descriptor;
}

describe("texturePlan", () => {
  it.each(SEEDED)("names only registered recipes, once each, for $slug in every colourway", ({ descriptor }) => {
    for (const colorKey of Object.keys(descriptor.colorways)) {
      const plan = texturePlan(descriptor, colorKey);
      expect(plan.every((key) => Object.hasOwn(WORKER_RECIPES, key)), colorKey).toBe(true);
      expect(new Set(plan).size, colorKey).toBe(plan.length);
    }
  });

  it.each(SEEDED)("covers the textures of every finish $slug wears", ({ descriptor }) => {
    for (const [colorKey, colorway] of Object.entries(descriptor.colorways)) {
      const plan = texturePlan(descriptor, colorKey);
      const finishes = [colorway.bodyFinish, colorway.accentFinish, colorway.softFinish];
      for (const recipe of finishes.flatMap(finishTextureRecipes)) expect(plan, colorKey).toContain(recipe.key);
    }
  });

  it("plans the walnut TT-1's grain, its record and its label print", () => {
    const plan = texturePlan(seeded("okuri-tt1"), "walnut");
    expect(plan).toEqual(
      expect.arrayContaining(["wood-color", "wood-orm", "turntable-label-print", "turntable-record-orm", "turntable-record-normal"]),
    );
    expect(plan).toEqual(expect.arrayContaining(["brushed-normal", "brushed-orm", "fabric-normal"]));
  });

  it("plans no wood for the lacquered TT-1", () => {
    const plan = texturePlan(seeded("okuri-tt1"), "black");
    expect(plan.filter((key) => key.startsWith("wood-"))).toEqual([]);
    expect(plan).toContain("turntable-label-print");
  });

  it("plans the grille for every over-ear, which builds its grille material for any back", () => {
    for (const { descriptor } of SEEDED.filter((product) => product.descriptor.family === "over-ear")) {
      expect(texturePlan(descriptor, null)).toEqual(expect.arrayContaining(["grille-color", "grille-orm", "grille-normal"]));
    }
  });

  it("plans the arc stand's laminate and cork, and no studio materials it never uses", () => {
    const plan = texturePlan(seeded("halde-arc"), "walnut");
    expect(plan).toEqual(
      expect.arrayContaining(["headphone-stand-laminate-edge", "headphone-stand-cork-color", "headphone-stand-cork-normal", "wood-orm"]),
    );
    expect(plan).not.toContain("fabric-normal");
  });

  it("plans the soundbar's wool cloth in every colourway", () => {
    const descriptor = seeded("nordhavn-line");
    for (const colorKey of Object.keys(descriptor.colorways)) {
      expect(texturePlan(descriptor, colorKey), colorKey).toEqual(expect.arrayContaining(["soundbar-cloth-color", "soundbar-cloth-normal"]));
    }
  });

  it("plans the diffuser for the lantern only", () => {
    const diffuser = ["portable-speaker-diffuser-ribs", "portable-speaker-diffuser-glow"];
    expect(texturePlan(seeded("calder-lantern"), null)).toEqual(expect.arrayContaining(["grille-color", ...diffuser]));
    for (const slug of ["calder-can", "sotto-radio"]) {
      const plan = texturePlan(seeded(slug), null);
      expect(plan.filter((key) => diffuser.includes(key)), slug).toEqual([]);
    }
  });

  it("falls back to the first colourway, as the model does", () => {
    const descriptor = seeded("okuri-tt1");
    const [first] = Object.keys(descriptor.colorways);
    expect(texturePlan(descriptor, "no-such-colour")).toEqual(texturePlan(descriptor, first));
    expect(texturePlan(descriptor, null)).toEqual(texturePlan(descriptor, first));
  });

  it("plans nothing for a GLB, which brings its own textures", () => {
    const glb: ModelDescriptor = { kind: "gltf", src: "/models/products/x.glb", scale: 1, rotationY: 0 };
    expect(texturePlan(glb, null)).toEqual([]);
  });
});
