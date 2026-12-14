import { beforeEach, describe, expect, it, vi } from "vitest";

import { latePrograms, warmUpName } from "@/components/three/canvas/late-programs";
import { createFinishMaterial } from "@/components/three/materials/finishes";
import { fadeStandIns } from "@/components/three/materials/use-colorway-materials";

/**
 * In development a live stage names the shader programs that appear after it was ready (a frame
 * linked them). A colourway fade's stand-ins link on purpose, outside any frame, before the fade:
 * they are not late, and naming them only hides the real ones.
 */

beforeEach(() => {
  // Textures these tests build outside a prepared model warn in development; not what is tested.
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

/** A program as three lists it: named after the material that made it. */
function program(name: string) {
  return { name, cacheKey: `${name}#key` };
}

describe("latePrograms", () => {
  it("names the programs that appeared since the stage was ready", () => {
    const body = program("body");
    const label = program("record-label");
    const unnamed = program("");

    expect(latePrograms([body, label, unnamed], new Set([body]))).toEqual([label, unnamed]);
    expect(latePrograms([body], new Set([body]))).toEqual([]);
  });

  it("leaves out the programs a warm-up stand-in made", () => {
    const known = program("body");
    const standIn = program(warmUpName("body"));
    const late = program("accent");

    expect(standIn.name).toBe("body (warm-up)");
    expect(latePrograms([known, standIn, late], new Set([known]))).toEqual([late]);
  });

  it("leaves out the stand-ins of a fade that swaps the finish", () => {
    const material = createFinishMaterial("brushed-metal", "#c8c8c8", "body");
    material.name = "body";
    const standIns = fadeStandIns(material, { hex: "#c8c8c8", finish: "gloss" });

    expect(standIns.length).toBeGreaterThan(0);
    expect(latePrograms(standIns.map((standIn) => program(standIn.name)), new Set())).toEqual([]);
    standIns.forEach((standIn) => standIn.dispose());
    material.dispose();
  });
});
