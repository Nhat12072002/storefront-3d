import { describe, expect, it } from "vitest";

import { TURN_CHAPTERS, TURN_COPY, TURN_STOPS } from "@/components/home/turn/turn-config";
import { SHOWCASE } from "@/config/showcase";

import { HIFI } from "../../prisma/seed-data/products/hifi";

/**
 * One turn's table (spec 1.1): every fact it quotes is on the seeded TT-1's spec sheet, and the
 * stops and their rests fill the scroll exactly once.
 */

const tt1 = HIFI.find((product) => product.slug === SHOWCASE.turn.slug);

describe("one turn config", () => {
  it("shows a product the catalogue sells, in a colour it is made in", () => {
    expect(tt1).toBeDefined();
    expect(tt1?.colorways.map((colorway) => colorway.key)).toContain(SHOWCASE.turn.colorKey);
  });

  it("quotes only spec labels the seeded TT-1 has", () => {
    const labels = new Set(tt1?.specs.map((spec) => spec.label));
    for (const chapter of TURN_CHAPTERS) {
      for (const label of chapter.specLabels) expect(labels, `${chapter.label}: ${label}`).toContain(label);
    }
  });

  it("has one chapter per stop, a full turn from 0° to 360° in rising steps", () => {
    expect(TURN_CHAPTERS).toHaveLength(TURN_STOPS.length);
    expect(TURN_STOPS[0].theta).toBe(0);
    expect(TURN_STOPS[TURN_STOPS.length - 1].theta).toBe(360);
    TURN_STOPS.slice(1).forEach((stop, index) => expect(stop.theta).toBeGreaterThan(TURN_STOPS[index].theta));
  });

  it("fills the scroll exactly: the rests plus four equal moves sum to 1", () => {
    const dwells = TURN_STOPS.reduce((sum, stop) => sum + stop.dwell, 0);
    expect(dwells).toBeCloseTo(0.42, 12);
    const move = (1 - dwells) / (TURN_STOPS.length - 1);
    expect(move).toBeCloseTo(0.145, 12);
    expect(dwells + move * (TURN_STOPS.length - 1)).toBeCloseTo(1, 12);
  });

  it("words everything in sentence case, without exclamation marks", () => {
    const words = [
      TURN_COPY.title,
      TURN_COPY.intro,
      TURN_COPY.staticIntro(4),
      TURN_COPY.staticIntro(1),
      TURN_COPY.skip,
      ...TURN_CHAPTERS.map((chapter) => chapter.headline),
    ];
    for (const text of words) {
      expect(text).not.toContain("!");
      expect(text[0]).toBe(text[0].toUpperCase());
    }
    expect(TURN_COPY.staticIntro(4)).toBe("One turn in four views. Every figure is from its spec sheet.");
  });
});
