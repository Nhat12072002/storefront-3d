import { describe, expect, it } from "vitest";

import { parseDimensions } from "@/components/three/models/dimensions";
import { geometryPlan } from "@/components/three/models/geometry-plans";
import { cableGeometryKey } from "@/components/three/models/over-ear/cable";
import { controlGeometryKey, controlGeometrySteps } from "@/components/three/models/over-ear/cup-controls";
import { CUP_PIECES, cupPieceKey } from "@/components/three/models/over-ear/cup-geometry";
import { headbandGeometryKey } from "@/components/three/models/over-ear/headband";
import { computeOverEarLayout, layoutKey } from "@/components/three/models/over-ear/layout";
import { yokeGeometryKey } from "@/components/three/models/over-ear/yoke";
import { driverGeometryKey } from "@/components/three/models/shared/driver";
import { completeSteps } from "@/components/three/models/shared/geometry-prebuild";

import { buildModelDescriptor } from "../../prisma/seed-data/build/model-descriptor";
import { HEADPHONES } from "../../prisma/seed-data/products/headphones";

/**
 * The over-ear model takes its prebuilt geometry by key: every key of its plan must be the one
 * its components ask for, or the prebuild is wasted and the model builds as it mounts.
 */

const OVER_EARS = HEADPHONES.map((product) => ({ product, descriptor: buildModelDescriptor(product) })).filter(
  ({ descriptor }) => descriptor.kind === "procedural" && descriptor.family === "over-ear",
);

function layoutOf(entry: (typeof OVER_EARS)[number]) {
  const { descriptor, product } = entry;
  if (descriptor.kind !== "procedural" || descriptor.family !== "over-ear") throw new Error("Not an over-ear");
  return computeOverEarLayout(descriptor.params, parseDimensions(product.dimensions));
}

describe("the over-ear geometry plan", () => {
  it("covers the seeded over-ear products", () => {
    expect(OVER_EARS.map(({ product }) => product.slug)).toEqual(expect.arrayContaining(["sotto-one", "calder-drift"]));
  });

  it("plans every piece under the key its component takes it by", () => {
    for (const entry of OVER_EARS) {
      const layout = layoutOf(entry);
      const keys = geometryPlan(entry.descriptor, parseDimensions(entry.product.dimensions)).map((planned) => planned.key);
      const expected = [
        ...CUP_PIECES.map((piece) => cupPieceKey(layout, piece)),
        driverGeometryKey(layoutKey(layout), layout.driverRadius),
        controlGeometryKey(layout),
        yokeGeometryKey(layout),
        headbandGeometryKey(layout),
        ...(layout.params.wired ? [cableGeometryKey(layout)] : []),
      ];
      expect(keys, entry.product.slug).toEqual(expected);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("never shares a key between two products, so one mounted model never holds another's piece", () => {
    const keysOf = (entry: (typeof OVER_EARS)[number]) =>
      new Set(geometryPlan(entry.descriptor, parseDimensions(entry.product.dimensions)).map((planned) => planned.key));
    const [first, ...others] = OVER_EARS.filter((entry, index, all) => all.findIndex((other) => layoutKey(layoutOf(other)) === layoutKey(layoutOf(entry))) === index);
    const firstKeys = keysOf(first);
    for (const other of others) for (const key of keysOf(other)) expect(firstKeys.has(key)).toBe(false);
  });

  it("builds the cup controls in steps, the same pieces as in one go", () => {
    const steps = controlGeometrySteps();
    let count = 0;
    let result = steps.next();
    while (!result.done) {
      count += 1;
      result = steps.next();
    }
    expect(count).toBeGreaterThan(1);
    const stepped = result.value;
    const whole = completeSteps(controlGeometrySteps());
    expect(Object.keys(stepped)).toEqual(Object.keys(whole));
    for (const name of Object.keys(whole) as Array<keyof typeof whole>) {
      expect(stepped[name].getAttribute("position").count).toBe(whole[name].getAttribute("position").count);
    }
  });
});
