import { describe, expect, it } from "vitest";

import { ANATOMY_STORY, anatomyExplode, areDotsShown, PART_LEADERS, partLeader } from "@/components/three/anatomy/anatomy-channel";
import { ANATOMY_STILL_VIEW } from "@/lib/showcase-stills";
import { productParts } from "@/lib/three/product-parts";

/**
 * Anatomy's storyboard: the plate's passage through the viewport takes the product apart and puts
 * it back, the numbered balloons come in once the layers stand apart, and the scrub ends on the
 * exploded still's pose.
 */

describe("anatomyExplode", () => {
  it("rests assembled before the passage starts and fully apart after it ends", () => {
    expect(anatomyExplode(0)).toBe(0);
    expect(anatomyExplode(ANATOMY_STORY.explodeFrom)).toBe(0);
    expect(anatomyExplode(ANATOMY_STORY.explodeTo)).toBe(1);
    expect(anatomyExplode(1)).toBe(1);
  });

  it("follows the scroll both ways, without holding the product shut", () => {
    const middle = (ANATOMY_STORY.explodeFrom + ANATOMY_STORY.explodeTo) / 2;
    expect(anatomyExplode(middle)).toBeCloseTo(0.5, 6);
    let previous = -1;
    for (let q = 0; q <= 1; q += 0.01) {
      const explode = anatomyExplode(q);
      expect(explode).toBeGreaterThanOrEqual(previous);
      previous = explode;
    }
  });
});

describe("areDotsShown", () => {
  it("brings the balloons in above dotsIn and takes them away below dotsOut", () => {
    expect(areDotsShown(ANATOMY_STORY.dotsIn - 0.01, false)).toBe(false);
    expect(areDotsShown(ANATOMY_STORY.dotsIn, false)).toBe(true);
    expect(areDotsShown(ANATOMY_STORY.dotsOut, true)).toBe(true);
    expect(areDotsShown(ANATOMY_STORY.dotsOut - 0.01, true)).toBe(false);
  });

  it("holds between the two thresholds, so a scroll at the edge does not flicker", () => {
    const between = (ANATOMY_STORY.dotsIn + ANATOMY_STORY.dotsOut) / 2;
    expect(areDotsShown(between, true)).toBe(true);
    expect(areDotsShown(between, false)).toBe(false);
  });
});

describe("the exploded pose", () => {
  it("is the exploded still's, so the still is the scrub's last frame", () => {
    expect(ANATOMY_STORY.exploded).toEqual({ azimuth: ANATOMY_STILL_VIEW.azimuth, elevation: ANATOMY_STILL_VIEW.elevation });
    expect(ANATOMY_STILL_VIEW.explode).toBe(1);
  });
});

describe("partLeader", () => {
  const overEar = productParts({ family: "over-ear", specs: [], materials: "" }).map((entry) => entry.part);

  it("gives every over-ear part a leader, alternating along the cup's layers", () => {
    for (const part of overEar) expect(PART_LEADERS[part]).toBeDefined();
    const layers = ["cushion-right", "baffle-right", "driver-right", "housing-right", "cap-right"];
    const directions = layers.map((part) => partLeader(part).direction);
    for (let index = 1; index < directions.length; index++) expect(directions[index]).not.toBe(directions[index - 1]);
  });

  it("stands an unknown part's balloon up at one unit", () => {
    expect(partLeader("platter")).toEqual({ direction: "up", reach: 1 });
  });
});
