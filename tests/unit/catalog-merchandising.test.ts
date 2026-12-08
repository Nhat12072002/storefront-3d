import { describe, expect, it } from "vitest";

import { POLICIES } from "@/config/store";
import {
  BEST_SELLER_RANK_LIMIT,
  getNewArrivalCutoff,
  isNewArrival,
  rankRelatedProducts,
} from "@/domain/catalog/merchandising";

const NOW = new Date("2026-12-08T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_MS);
}

describe("isNewArrival", () => {
  it("uses the store's new-arrival window", () => {
    expect(POLICIES.newArrivalDays).toBe(60);
    expect(getNewArrivalCutoff(NOW).getTime()).toBe(daysAgo(POLICIES.newArrivalDays).getTime());
  });

  it("is new inside the window, including its first and last moment", () => {
    expect(isNewArrival(daysAgo(26), NOW)).toBe(true);
    expect(isNewArrival(NOW, NOW)).toBe(true);
    expect(isNewArrival(daysAgo(60), NOW)).toBe(true);
  });

  it("is not new once the window has passed", () => {
    expect(isNewArrival(daysAgo(61), NOW)).toBe(false);
    expect(isNewArrival(daysAgo(418), NOW)).toBe(false);
  });

  it("is never new when unpublished or scheduled for later", () => {
    expect(isNewArrival(null, NOW)).toBe(false);
    expect(isNewArrival(new Date(NOW.getTime() + DAY_MS), NOW)).toBe(false);
  });

  it("accepts a custom window", () => {
    expect(isNewArrival(daysAgo(10), NOW, 7)).toBe(false);
    expect(isNewArrival(daysAgo(5), NOW, 7)).toBe(true);
  });
});

describe("rankRelatedProducts", () => {
  it("puts the same category first, then sales, then name", () => {
    const ranked = rankRelatedProducts([
      { name: "Halde Arc Stand", salesCount: 90, isSameCategory: false },
      { name: "Calder Drift", salesCount: 40, isSameCategory: true },
      { name: "Okuri Kumo", salesCount: 40, isSameCategory: true },
      { name: "Sotto One Open", salesCount: 55, isSameCategory: true },
      { name: "Sotto Bud", salesCount: 120, isSameCategory: false },
    ]);
    expect(ranked.map((candidate) => candidate.name)).toEqual([
      "Sotto One Open",
      "Calder Drift",
      "Okuri Kumo",
      "Sotto Bud",
      "Halde Arc Stand",
    ]);
  });

  it("does not reorder its input", () => {
    const input = [
      { name: "B", salesCount: 1, isSameCategory: false },
      { name: "A", salesCount: 2, isSameCategory: true },
    ];
    rankRelatedProducts(input);
    expect(input.map((candidate) => candidate.name)).toEqual(["B", "A"]);
  });
});

describe("best seller rank", () => {
  it("flags the top six", () => {
    expect(BEST_SELLER_RANK_LIMIT).toBe(6);
  });
});
