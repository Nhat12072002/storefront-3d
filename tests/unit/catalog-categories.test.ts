import { describe, expect, it } from "vitest";

import { buildCategoryPaths, rollUpCategoryCounts, type CategoryNode } from "@/domain/catalog/categories";

const TREE: CategoryNode[] = [
  { slug: "speakers", parentSlug: null },
  { slug: "bookshelf", parentSlug: "speakers" },
  { slug: "portable", parentSlug: "speakers" },
  { slug: "outdoor", parentSlug: "portable" },
  { slug: "headphones", parentSlug: null },
];

describe("buildCategoryPaths", () => {
  it("lists each category followed by its ancestors, nearest first", () => {
    const paths = buildCategoryPaths(TREE);
    expect(paths.get("speakers")).toEqual(["speakers"]);
    expect(paths.get("bookshelf")).toEqual(["bookshelf", "speakers"]);
    expect(paths.get("outdoor")).toEqual(["outdoor", "portable", "speakers"]);
  });

  it("stops at an unknown parent", () => {
    const paths = buildCategoryPaths([{ slug: "orphan", parentSlug: "missing" }]);
    expect(paths.get("orphan")).toEqual(["orphan"]);
  });

  it("stops at a cycle instead of looping", () => {
    const paths = buildCategoryPaths([
      { slug: "a", parentSlug: "b" },
      { slug: "b", parentSlug: "a" },
    ]);
    expect(paths.get("a")).toEqual(["a", "b"]);
    expect(paths.get("b")).toEqual(["b", "a"]);
  });
});

describe("rollUpCategoryCounts", () => {
  it("adds the products of every descendant to each ancestor", () => {
    const totals = rollUpCategoryCounts(
      TREE,
      new Map([
        ["bookshelf", 3],
        ["portable", 2],
        ["outdoor", 1],
        ["headphones", 6],
      ]),
    );
    expect(totals.get("speakers")).toBe(6);
    expect(totals.get("portable")).toBe(3);
    expect(totals.get("outdoor")).toBe(1);
    expect(totals.get("headphones")).toBe(6);
  });

  it("reports zero for categories without products", () => {
    const totals = rollUpCategoryCounts(TREE, new Map());
    expect([...totals.values()].every((count) => count === 0)).toBe(true);
    expect(totals.size).toBe(TREE.length);
  });
});
