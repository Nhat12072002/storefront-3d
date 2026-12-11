import { describe, expect, it } from "vitest";

import { SHOWCASE } from "@/config/showcase";
import { productImagePath } from "@/lib/product-images";
import { anatomyDotsPath, anatomyStillPath, TURN_STILL_THETAS, turnStillPath } from "@/lib/showcase-stills";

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
