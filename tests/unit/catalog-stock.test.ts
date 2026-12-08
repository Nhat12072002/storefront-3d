import { describe, expect, it } from "vitest";

import {
  getAvailableUnits,
  getBestStockStatus,
  getStockStatus,
  getVariantStock,
  isInStock,
  isPurchasable,
  type InventoryLevel,
} from "@/domain/catalog/stock";

function level(quantity: number, overrides: Partial<InventoryLevel> = {}): InventoryLevel {
  return { quantity, reserved: 0, lowStockThreshold: 5, allowBackorder: false, ...overrides };
}

describe("getAvailableUnits", () => {
  it("subtracts reserved units from the quantity", () => {
    expect(getAvailableUnits(level(12, { reserved: 4 }))).toBe(8);
  });

  it("never goes below zero", () => {
    expect(getAvailableUnits(level(2, { reserved: 5 }))).toBe(0);
    expect(getAvailableUnits(level(-3))).toBe(0);
  });
});

describe("getVariantStock", () => {
  it("treats a variant without an inventory row as sold out", () => {
    expect(getVariantStock(null)).toEqual({ status: "out_of_stock", available: 0 });
    expect(getVariantStock(undefined)).toEqual({ status: "out_of_stock", available: 0 });
  });

  it("is in stock above the low-stock threshold", () => {
    expect(getVariantStock(level(40))).toEqual({ status: "in_stock", available: 40 });
    expect(getVariantStock(level(6))).toEqual({ status: "in_stock", available: 6 });
  });

  it("is low stock at or below the threshold, measured on available units", () => {
    expect(getVariantStock(level(5))).toEqual({ status: "low_stock", available: 5 });
    expect(getVariantStock(level(1))).toEqual({ status: "low_stock", available: 1 });
    expect(getVariantStock(level(9, { reserved: 4 }))).toEqual({ status: "low_stock", available: 5 });
    expect(getVariantStock(level(3, { lowStockThreshold: 2 }))).toEqual({ status: "in_stock", available: 3 });
  });

  it("is out of stock at zero available units without backorder", () => {
    expect(getVariantStock(level(0))).toEqual({ status: "out_of_stock", available: 0 });
    expect(getVariantStock(level(3, { reserved: 3 }))).toEqual({ status: "out_of_stock", available: 0 });
  });

  it("is on backorder at zero available units when backorder is allowed", () => {
    expect(getVariantStock(level(0, { allowBackorder: true }))).toEqual({ status: "backorder", available: 0 });
    expect(getVariantStock(level(-2, { allowBackorder: true }))).toEqual({ status: "backorder", available: 0 });
  });

  it("ignores the backorder flag while units are available", () => {
    expect(getVariantStock(level(30, { allowBackorder: true }))).toEqual({ status: "in_stock", available: 30 });
  });

  it("agrees with getStockStatus", () => {
    expect(getStockStatus(level(2))).toBe("low_stock");
    expect(getStockStatus(null)).toBe("out_of_stock");
  });
});

describe("getBestStockStatus", () => {
  it("picks the best status among the variants", () => {
    expect(getBestStockStatus(["out_of_stock", "low_stock", "in_stock"])).toBe("in_stock");
    expect(getBestStockStatus(["out_of_stock", "low_stock", "backorder"])).toBe("low_stock");
    expect(getBestStockStatus(["out_of_stock", "backorder"])).toBe("backorder");
    expect(getBestStockStatus(["out_of_stock", "out_of_stock"])).toBe("out_of_stock");
  });

  it("calls a product without variants sold out", () => {
    expect(getBestStockStatus([])).toBe("out_of_stock");
  });
});

describe("isPurchasable and isInStock", () => {
  it("lets backorder be bought but not count as in stock", () => {
    expect(isPurchasable("backorder")).toBe(true);
    expect(isInStock("backorder")).toBe(false);
  });

  it("treats in-stock and low-stock variants as both", () => {
    for (const status of ["in_stock", "low_stock"] as const) {
      expect(isPurchasable(status)).toBe(true);
      expect(isInStock(status)).toBe(true);
    }
  });

  it("treats sold-out variants as neither", () => {
    expect(isPurchasable("out_of_stock")).toBe(false);
    expect(isInStock("out_of_stock")).toBe(false);
  });
});
