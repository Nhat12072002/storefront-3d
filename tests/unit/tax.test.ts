import { describe, expect, it } from "vitest";

import { calculateTax, resolveTaxRate } from "@/domain/tax";

describe("resolveTaxRate", () => {
  it("uses the state rate for a US address", () => {
    expect(resolveTaxRate({ country: "US", region: "CA" })).toBe(0.0725);
    expect(resolveTaxRate({ country: "US", region: "NY" })).toBe(0.04);
  });

  it("returns zero for states without sales tax", () => {
    expect(resolveTaxRate({ country: "US", region: "OR" })).toBe(0);
  });

  it("cannot estimate a region-based country without a known region", () => {
    expect(resolveTaxRate({ country: "US" })).toBeNull();
    expect(resolveTaxRate({ country: "US", region: null })).toBeNull();
    expect(resolveTaxRate({ country: "US", region: "ZZ" })).toBeNull();
    expect(resolveTaxRate({ country: "CA", region: "" })).toBeNull();
  });

  it("uses the province rate for Canada", () => {
    expect(resolveTaxRate({ country: "CA", region: "QC" })).toBe(0.14975);
    expect(resolveTaxRate({ country: "CA", region: "AB" })).toBe(0.05);
  });

  it("uses the national rate where there are no regions", () => {
    expect(resolveTaxRate({ country: "DK" })).toBe(0.25);
    expect(resolveTaxRate({ country: "DE", region: "BY" })).toBe(0.19);
    expect(resolveTaxRate({ country: "AU", region: "NSW" })).toBe(0.1);
  });

  it("normalises case and whitespace", () => {
    expect(resolveTaxRate({ country: " us ", region: " ca " })).toBe(0.0725);
    expect(resolveTaxRate({ country: "dk" })).toBe(0.25);
  });

  it("does not tax destinations it knows nothing about", () => {
    expect(resolveTaxRate({ country: "BR" })).toBe(0);
  });
});

describe("calculateTax", () => {
  it("applies the rate to the taxable amount", () => {
    expect(calculateTax(44_900, 0.25)).toBe(11_225);
    expect(calculateTax(10_000, 0.19)).toBe(1_900);
  });

  it("rounds half-up where floating point would round down", () => {
    // 200 × 0.0725 = 14.5 exactly; Math.round(200 * 0.0725) gives 14.
    expect(calculateTax(200, 0.0725)).toBe(15);
    // 10 000 × 0.14975 = 1 497.5
    expect(calculateTax(10_000, 0.14975)).toBe(1_498);
    // 800 × 0.06875 = 55.0 exactly
    expect(calculateTax(800, 0.06875)).toBe(55);
  });

  it("rounds down below the half cent and up above it", () => {
    // 40 410 × 0.0725 = 2 929.725
    expect(calculateTax(40_410, 0.0725)).toBe(2_930);
    // 12 345 × 0.06 = 740.7
    expect(calculateTax(12_345, 0.06)).toBe(741);
    // 12 340 × 0.0625 = 771.25
    expect(calculateTax(12_340, 0.0625)).toBe(771);
  });

  it("returns zero for a zero rate, a zero amount or a negative amount", () => {
    expect(calculateTax(44_900, 0)).toBe(0);
    expect(calculateTax(0, 0.25)).toBe(0);
    expect(calculateTax(-500, 0.25)).toBe(0);
    expect(calculateTax(44_900, -0.1)).toBe(0);
  });

  it("always returns whole cents", () => {
    for (let amount = 1; amount <= 2_000; amount += 7) {
      for (const rate of [0.04, 0.0725, 0.06875, 0.14975, 0.21, 0.25]) {
        expect(Number.isInteger(calculateTax(amount, rate))).toBe(true);
      }
    }
  });

  it("stays exact for large orders", () => {
    expect(calculateTax(1_234_567_800, 0.0725)).toBe(89_506_166);
  });
});
