import { readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { SEED_PRODUCTS } from "../../prisma/seed-data/products";

import { SHOWCASE } from "@/config/showcase";
import { PRODUCT_IMAGE_SIZE, productImagePath } from "@/lib/product-images";
import { readAnatomyDots } from "@/lib/anatomy-dots";
import { inspectPicture } from "@/lib/picture-bytes";
import {
  ANATOMY_STILL_VIEW,
  anatomyDotsPath,
  anatomyStillPath,
  parseAnatomyDots,
  SHOWCASE_STILL_MAX_BYTES,
  TURN_STILL_THETAS,
  turnStillPath,
} from "@/lib/showcase-stills";

/**
 * Where the showcase stills live. The renderer writes and the sections read through these paths,
 * so a change here moves both; these tests pin the names the committed files use.
 */

describe("turn stills", () => {
  const { slug, colorKey } = SHOWCASE.turn;

  it("name the three new views by their angle in three digits", () => {
    expect(turnStillPath(slug, colorKey, 90)).toBe("/images/turn/okuri-tt1/walnut-090.webp");
    expect(turnStillPath(slug, colorKey, 180)).toBe("/images/turn/okuri-tt1/walnut-180.webp");
    expect(turnStillPath(slug, colorKey, 270)).toBe("/images/turn/okuri-tt1/walnut-270.webp");
  });

  it("start and end the turn on the product's hero cut-out, not a new file", () => {
    const hero = productImagePath(slug, colorKey, "hero");
    expect(hero).toBe("/images/products/okuri-tt1/walnut-hero.webp");
    expect(turnStillPath(slug, colorKey, 0)).toBe(hero);
    expect(turnStillPath(slug, colorKey, 360)).toBe(hero);
  });

  it("wrap any angle into one turn and round it to a whole degree", () => {
    expect(turnStillPath(slug, colorKey, 450)).toBe(turnStillPath(slug, colorKey, 90));
    expect(turnStillPath(slug, colorKey, -90)).toBe(turnStillPath(slug, colorKey, 270));
    expect(turnStillPath(slug, colorKey, 89.6)).toBe(turnStillPath(slug, colorKey, 90));
    expect(turnStillPath(slug, colorKey, 359.7)).toBe(turnStillPath(slug, colorKey, 0));
  });

  it("are rendered at the four quarter turns, from the hero heading", () => {
    expect(TURN_STILL_THETAS).toEqual([0, 90, 180, 270]);
  });
});

describe("anatomy stills", () => {
  const { slug, colorKey } = SHOWCASE.anatomy;

  it("pair the exploded picture with the part positions rendered with it", () => {
    expect(anatomyStillPath(slug, colorKey)).toBe("/images/anatomy/calder-drift/moss.webp");
    expect(anatomyDotsPath(slug, colorKey)).toBe("/images/anatomy/calder-drift/moss.json");
  });
});

describe("anatomy dots", () => {
  const dots = {
    azimuth: 30,
    elevation: 14,
    explode: 1,
    dots: [
      { part: "cushion-right", x: 41.5, y: 58.25 },
      { part: "driver-right", x: 52, y: 55.75 },
    ],
  };

  it("are rendered fully apart, at the angle view's lens", () => {
    expect(ANATOMY_STILL_VIEW).toEqual({ view: "angle", azimuth: 30, elevation: 14, explode: 1 });
  });

  it("read the pose and each part's position in percent of the still", () => {
    expect(parseAnatomyDots(dots)).toEqual(dots);
    expect(parseAnatomyDots({ ...dots, dots: [] })?.dots).toEqual([]);
  });

  it("refuse a file that is not a dots file", () => {
    expect(parseAnatomyDots(null)).toBeNull();
    expect(parseAnatomyDots({ ...dots, dots: [{ part: "cap-right", x: 101, y: 50 }] })).toBeNull();
    expect(parseAnatomyDots({ ...dots, dots: [{ part: "", x: 10, y: 50 }] })).toBeNull();
    expect(parseAnatomyDots({ ...dots, explode: 2 })).toBeNull();
    expect(parseAnatomyDots({ dots: dots.dots })).toBeNull();
  });

  it("are missing, not an error, before a still is rendered", () => {
    expect(readAnatomyDots("no-such-product", "moss")).toBeNull();
  });
});

describe("showcase still budget", () => {
  it("is 120 KB a file", () => {
    expect(SHOWCASE_STILL_MAX_BYTES).toBe(120_000);
  });
});

/** A committed still under public/: a square 1600 px WebP cut-out with alpha, within the budget. */
function expectShowcaseStill(sitePath: string) {
  const file = path.join(process.cwd(), "public", sitePath);
  expect(statSync(file).size).toBeLessThanOrEqual(SHOWCASE_STILL_MAX_BYTES);
  expect(inspectPicture(readFileSync(file))).toEqual({
    contentType: "image/webp",
    ...PRODUCT_IMAGE_SIZE,
    hasAlpha: true,
  });
}

describe("committed turn stills", () => {
  const { slug, colorKey } = SHOWCASE.turn;

  it.each(TURN_STILL_THETAS.filter((theta) => theta !== 0))("θ %i is a cut-out within the budget", (theta) => {
    expectShowcaseStill(turnStillPath(slug, colorKey, theta));
  });
});

describe("committed anatomy stills", () => {
  /** Every over-ear product in its default colour, and the showcase's own colour. */
  const stills = SEED_PRODUCTS.filter((product) => product.model.family === "over-ear").map((product) => ({
    slug: product.slug,
    colorKey: product.colorways[0].key,
  }));

  it("cover the six over-ear products, the showcase's colour among them", () => {
    expect(stills).toHaveLength(6);
    expect(stills).toContainEqual({ slug: SHOWCASE.anatomy.slug, colorKey: SHOWCASE.anatomy.colorKey });
  });

  it.each(stills)("$slug $colorKey is a cut-out within the budget, with its dots", ({ slug, colorKey }) => {
    expectShowcaseStill(anatomyStillPath(slug, colorKey));
    const dots = readAnatomyDots(slug, colorKey);
    expect(dots).toMatchObject({ azimuth: ANATOMY_STILL_VIEW.azimuth, elevation: ANATOMY_STILL_VIEW.elevation, explode: 1 });
    // The parts of the drawing, in drawing order, each on the picture.
    expect(dots?.dots.map((dot) => dot.part)).toEqual(expect.arrayContaining(["cushion-right", "driver-right", "housing-right"]));
    expect(dots?.dots.length).toBeGreaterThanOrEqual(4);
  });
});
