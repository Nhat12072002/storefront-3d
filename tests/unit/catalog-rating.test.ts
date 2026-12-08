import { describe, expect, it } from "vitest";

import { MAX_RATING, MIN_RATING, roundRatingAverage, summarizeRatings } from "@/domain/catalog/rating";

describe("summarizeRatings", () => {
  it("returns an empty summary without reviews", () => {
    expect(summarizeRatings([])).toEqual({ average: 0, count: 0, distribution: [0, 0, 0, 0, 0] });
  });

  it("counts reviews per star, index 0 being one star", () => {
    const summary = summarizeRatings([
      { rating: 5, count: 3 },
      { rating: 4, count: 1 },
      { rating: 1, count: 1 },
    ]);
    expect(summary.distribution).toEqual([1, 0, 0, 1, 3]);
    expect(summary.count).toBe(5);
  });

  it("averages to two decimals", () => {
    const summary = summarizeRatings([
      { rating: 5, count: 2 },
      { rating: 4, count: 1 },
    ]);
    expect(summary.average).toBe(4.67);
  });

  it("ignores star values outside the scale", () => {
    const summary = summarizeRatings([
      { rating: 0, count: 4 },
      { rating: 6, count: 2 },
      { rating: 3.5, count: 1 },
      { rating: 3, count: 1 },
    ]);
    expect(summary).toEqual({ average: 3, count: 1, distribution: [0, 0, 1, 0, 0] });
  });

  it("uses a one-to-five scale", () => {
    expect([MIN_RATING, MAX_RATING]).toEqual([1, 5]);
  });
});

describe("roundRatingAverage", () => {
  it("rounds to two decimals", () => {
    expect(roundRatingAverage(4.333_333)).toBe(4.33);
    expect(roundRatingAverage(4.666_666)).toBe(4.67);
    expect(roundRatingAverage(5)).toBe(5);
  });
});
