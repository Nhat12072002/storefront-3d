import { describe, expect, it } from "vitest";

import { ALL_PERMISSIONS, type Permission } from "@/domain/access/permissions";
import { PRESET_ROLES } from "@/domain/access/presets";
import { describeAccess, diffAccess, joinWords, phraseList, sortForReview } from "@/domain/access/summaries";

function presetKeys(id: string): readonly Permission[] {
  const preset = PRESET_ROLES.find((role) => role.id === id);
  if (!preset) throw new Error(`No preset ${id}`);
  return preset.permissions;
}

describe("describeAccess", () => {
  it("describes the Owner as everything, in all 14 areas", () => {
    const owner = describeAccess(ALL_PERMISSIONS);
    expect(owner.countLabel).toBe("42 of 42");
    expect(owner.areas.map((area) => area.number)).toEqual(
      Array.from({ length: 14 }, (_, index) => String(index + 1).padStart(2, "0")),
    );
    for (const area of owner.areas) {
      expect(area.missing).toEqual([]);
      expect(["view", "full"]).toContain(area.level);
    }
    expect(owner.areas.find((area) => area.area === "orders")?.summary).toBe("Everything");
    expect(owner.areas.find((area) => area.area === "reports")?.summary).toBe("See sales reports");
  });

  it("counts every preset", () => {
    expect(PRESET_ROLES.slice(1).map((role) => describeAccess(role.permissions).countLabel)).toEqual([
      "42 of 42",
      "28 of 42",
      "5 of 42",
      "5 of 42",
      "10 of 42",
      "11 of 42",
    ]);
  });

  it("describes the Catalog editor area by area", () => {
    const editor = describeAccess(presetKeys("role-catalog"));
    expect(editor.areas.map((area) => [area.label, area.level, area.summary])).toEqual([
      ["Products", "edit", "See products, edit product details and update product pictures"],
      ["Categories", "full", "Everything"],
    ]);
    expect(editor.areas[0]?.missing).toEqual([
      "products.create",
      "products.price",
      "products.stock",
      "products.publish",
      "products.archive",
    ]);
  });

  it("shows Support's orders as a custom mix and the Viewer's areas as view only", () => {
    const support = describeAccess(presetKeys("role-support"));
    expect(support.areas.find((area) => area.area === "orders")).toMatchObject({
      level: "custom",
      summary: "See orders and add notes to orders",
    });
    const viewer = describeAccess(presetKeys("role-viewer"));
    expect(viewer.areas).toHaveLength(11);
    for (const area of viewer.areas) expect(area.level).toBe("view");
  });

  it("describes no keys as no areas", () => {
    expect(describeAccess([])).toEqual({ areas: [], count: 0, total: 42, countLabel: "0 of 42" });
  });
});

describe("diffAccess", () => {
  it("lists what a promotion gives, money and access first", () => {
    const { gains, losses } = diffAccess(presetKeys("role-support"), presetKeys("role-manager"));
    expect(losses).toEqual([]);
    expect(gains).toEqual([
      "reports.view",
      "orders.cancel",
      "products.create",
      "products.price",
      "coupons.view",
      "coupons.manage",
      "orders.fulfil",
      "products.view",
      "products.edit",
      "products.stock",
      "products.publish",
      "products.archive",
      "products.pictures",
      "categories.view",
      "categories.manage",
      "appearance.view",
      "seasons.view",
      "seasons.edit",
    ]);
  });

  it("lists what a demotion takes", () => {
    const { gains, losses } = diffAccess(presetKeys("role-warehouse"), presetKeys("role-support"));
    expect(gains).toEqual([
      "customers.view",
      "customers.manage",
      "reviews.view",
      "reviews.moderate",
      "messages.view",
      "messages.manage",
      "newsletter.view",
      "newsletter.manage",
    ]);
    expect(losses).toEqual(["orders.fulfil", "products.view", "products.stock"]);
  });

  it("treats a customer as no keys, and closes both sides", () => {
    expect(diffAccess(null, ["orders.note"])).toEqual({ gains: ["orders.view", "orders.note"], losses: [] });
    expect(diffAccess(["products.create"], null).losses).toHaveLength(5);
    expect(diffAccess(["products.create"], ["products.create", "products.price"])).toEqual({ gains: [], losses: [] });
  });
});

describe("wording helpers", () => {
  it("joins words the way the messages read", () => {
    expect(joinWords([])).toBe("");
    expect(joinWords(["a"])).toBe("a");
    expect(joinWords(["a", "b"])).toBe("a and b");
    expect(joinWords(["a", "b", "c"], "or")).toBe("a, b or c");
  });

  it("puts money and access keys first for review", () => {
    expect(sortForReview(["orders.note", "users.view", "orders.view", "orders.refund"])).toEqual([
      "orders.refund",
      "users.view",
      "orders.view",
      "orders.note",
    ]);
  });

  it("lists phrases in catalogue order", () => {
    expect(phraseList(["orders.refund", "orders.view"])).toBe("see orders and refund orders");
  });
});
