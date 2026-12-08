import { describe, expect, it } from "vitest";

import { POLICIES } from "@/config/store";
import {
  MAX_QUANTITY_PER_LINE,
  checkQuantity,
  clampQuantity,
  describeQuantityProblem,
  getAvailability,
  reconcileLine,
  sellableUnits,
  type StockLevel,
} from "@/domain/inventory";

function stock(quantity: number, overrides: Partial<StockLevel> = {}): StockLevel {
  return { quantity, reserved: 0, allowBackorder: false, lowStockThreshold: 5, ...overrides };
}

describe("per-line cap", () => {
  it("comes from the store policy", () => {
    expect(MAX_QUANTITY_PER_LINE).toBe(POLICIES.maxQuantityPerLine);
    expect(MAX_QUANTITY_PER_LINE).toBe(10);
  });
});

describe("getAvailability", () => {
  it("treats a variant without an inventory row as sold out", () => {
    expect(getAvailability(null)).toEqual({ status: "out_of_stock", available: 0 });
    expect(getAvailability(undefined)).toEqual({ status: "out_of_stock", available: 0 });
  });

  it("reports healthy stock capped by the per-line policy", () => {
    expect(getAvailability(stock(40))).toEqual({ status: "in_stock", available: 10 });
  });

  it("reports the exact quantity when stock is below the cap", () => {
    expect(getAvailability(stock(7))).toEqual({ status: "in_stock", available: 7 });
  });

  it("flags low stock at or below the threshold", () => {
    expect(getAvailability(stock(5))).toEqual({ status: "low_stock", available: 5 });
    expect(getAvailability(stock(6))).toEqual({ status: "in_stock", available: 6 });
    expect(getAvailability(stock(3, { lowStockThreshold: 2 }))).toEqual({ status: "in_stock", available: 3 });
    expect(getAvailability(stock(1))).toEqual({ status: "low_stock", available: 1 });
  });

  it("is sold out at zero without backorders", () => {
    expect(getAvailability(stock(0))).toEqual({ status: "out_of_stock", available: 0 });
  });

  it("never reports a negative number of available units", () => {
    expect(getAvailability(stock(-4))).toEqual({ status: "out_of_stock", available: 0 });
  });

  it("offers the full cap on backorder when stock is zero or already owed", () => {
    expect(getAvailability(stock(0, { allowBackorder: true }))).toEqual({ status: "backorder", available: 10 });
    expect(getAvailability(stock(-3, { allowBackorder: true }))).toEqual({ status: "backorder", available: 10 });
  });

  it("lets a backorderable variant with a little stock sell up to the cap", () => {
    expect(getAvailability(stock(2, { allowBackorder: true }))).toEqual({ status: "low_stock", available: 10 });
  });

  it("subtracts reserved units, like the catalog does", () => {
    expect(sellableUnits(stock(12, { reserved: 4 }))).toBe(8);
    expect(getAvailability(stock(12, { reserved: 4 }))).toEqual({ status: "in_stock", available: 8 });
    expect(getAvailability(stock(7, { reserved: 3 }))).toEqual({ status: "low_stock", available: 4 });
    expect(getAvailability(stock(3, { reserved: 3 }))).toEqual({ status: "out_of_stock", available: 0 });
    expect(getAvailability(stock(3, { reserved: 3, allowBackorder: true }))).toEqual({
      status: "backorder",
      available: 10,
    });
  });
});

describe("clampQuantity", () => {
  const three = getAvailability(stock(3));

  it("keeps a quantity that fits", () => {
    expect(clampQuantity(2, three)).toEqual({ quantity: 2, wasReduced: false });
    expect(clampQuantity(3, three)).toEqual({ quantity: 3, wasReduced: false });
  });

  it("lowers a quantity that exceeds stock and says so", () => {
    expect(clampQuantity(5, three)).toEqual({ quantity: 3, wasReduced: true });
  });

  it("lowers a quantity that exceeds the per-line cap", () => {
    expect(clampQuantity(25, getAvailability(stock(80)))).toEqual({ quantity: 10, wasReduced: true });
  });

  it("clamps to zero when sold out", () => {
    expect(clampQuantity(1, getAvailability(stock(0)))).toEqual({ quantity: 0, wasReduced: true });
  });

  it("treats negative, fractional and non-finite requests safely", () => {
    expect(clampQuantity(-2, three)).toEqual({ quantity: 0, wasReduced: false });
    expect(clampQuantity(2.9, three)).toEqual({ quantity: 2, wasReduced: false });
    expect(clampQuantity(Number.NaN, three)).toEqual({ quantity: 0, wasReduced: false });
    expect(clampQuantity(Number.POSITIVE_INFINITY, three)).toEqual({ quantity: 0, wasReduced: false });
  });
});

describe("checkQuantity", () => {
  it("accepts quantities up to the stock on hand", () => {
    expect(checkQuantity(1, stock(3))).toEqual({ kind: "ok" });
    expect(checkQuantity(3, stock(3))).toEqual({ kind: "ok" });
  });

  it("reports how many are left when stock is the limit", () => {
    expect(checkQuantity(4, stock(3))).toEqual({ kind: "insufficient_stock", available: 3 });
    expect(checkQuantity(11, stock(10))).toEqual({ kind: "insufficient_stock", available: 10 });
  });

  it("reports the policy cap when stock would allow more", () => {
    expect(checkQuantity(11, stock(40))).toEqual({ kind: "over_line_limit", available: 10 });
    expect(checkQuantity(11, stock(0, { allowBackorder: true }))).toEqual({ kind: "over_line_limit", available: 10 });
  });

  it("reports sold out for empty or missing stock", () => {
    expect(checkQuantity(1, stock(0))).toEqual({ kind: "sold_out" });
    expect(checkQuantity(1, null)).toEqual({ kind: "sold_out" });
  });

  it("accepts a backorder within the cap", () => {
    expect(checkQuantity(4, stock(0, { allowBackorder: true }))).toEqual({ kind: "ok" });
  });

  it("counts reserved units as gone", () => {
    expect(checkQuantity(3, stock(5, { reserved: 2 }))).toEqual({ kind: "ok" });
    expect(checkQuantity(4, stock(5, { reserved: 2 }))).toEqual({ kind: "insufficient_stock", available: 3 });
    expect(checkQuantity(1, stock(2, { reserved: 2 }))).toEqual({ kind: "sold_out" });
  });
});

describe("reconcileLine", () => {
  it("keeps a line that is still fully available", () => {
    expect(reconcileLine({ isProductActive: true, stock: stock(40), quantity: 2 })).toEqual({
      quantity: 2,
      availability: { status: "in_stock", available: 10 },
      issues: [],
      isPurchasable: true,
    });
  });

  it("lowers a line to the stock that is left and flags it", () => {
    expect(reconcileLine({ isProductActive: true, stock: stock(3), quantity: 5 })).toEqual({
      quantity: 3,
      availability: { status: "low_stock", available: 3 },
      issues: ["quantity_reduced"],
      isPurchasable: true,
    });
  });

  it("lowers a line above the per-line cap", () => {
    const line = reconcileLine({ isProductActive: true, stock: stock(80), quantity: 14 });
    expect(line.quantity).toBe(10);
    expect(line.issues).toEqual(["quantity_reduced"]);
  });

  it("keeps a sold-out line out of the totals but remembers its quantity", () => {
    expect(reconcileLine({ isProductActive: true, stock: stock(0), quantity: 2 })).toEqual({
      quantity: 2,
      availability: { status: "out_of_stock", available: 0 },
      issues: ["out_of_stock"],
      isPurchasable: false,
    });
    expect(reconcileLine({ isProductActive: true, stock: null, quantity: 1 }).issues).toEqual(["out_of_stock"]);
  });

  it("flags an unpublished product as unavailable whatever its stock", () => {
    expect(reconcileLine({ isProductActive: false, stock: stock(40), quantity: 1 })).toEqual({
      quantity: 1,
      availability: { status: "out_of_stock", available: 0 },
      issues: ["unavailable"],
      isPurchasable: false,
    });
  });

  it("keeps a backordered line purchasable", () => {
    const line = reconcileLine({ isProductActive: true, stock: stock(0, { allowBackorder: true }), quantity: 2 });
    expect(line).toMatchObject({ quantity: 2, issues: [], isPurchasable: true });
    expect(line.availability.status).toBe("backorder");
  });
});

describe("describeQuantityProblem", () => {
  it("names the item when it is sold out", () => {
    expect(describeQuantityProblem({ kind: "sold_out" }, "Halde Desk Hook (Black)")).toBe(
      "Halde Desk Hook (Black) is sold out.",
    );
  });

  it("says how many are available, with singular and plural wording", () => {
    expect(describeQuantityProblem({ kind: "insufficient_stock", available: 3 }, "Okuri Kumo (Walnut)")).toBe(
      "Only 3 of Okuri Kumo (Walnut) are available.",
    );
    expect(describeQuantityProblem({ kind: "insufficient_stock", available: 1 }, "Okuri Kumo (Walnut)")).toBe(
      "Only 1 of Okuri Kumo (Walnut) is available.",
    );
  });

  it("mentions what the cart already holds", () => {
    expect(describeQuantityProblem({ kind: "insufficient_stock", available: 3 }, "Okuri Kumo (Walnut)", 2)).toBe(
      "Only 3 of Okuri Kumo (Walnut) are available. Your cart already has 2.",
    );
  });

  it("explains the per-order limit", () => {
    expect(describeQuantityProblem({ kind: "over_line_limit", available: 10 }, "Sotto One (Graphite)")).toBe(
      "You can buy up to 10 of Sotto One (Graphite) in one order.",
    );
  });
});
