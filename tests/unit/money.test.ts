import { describe, expect, it } from "vitest";

import { centsToDecimalString, discountPercent, formatMoney, parseMoneyInput } from "@/lib/money";

describe("money helpers", () => {
  it("formats whole and fractional amounts", () => {
    expect(formatMoney(44_900)).toBe("$449");
    expect(formatMoney(44_950)).toBe("$449.50");
    expect(formatMoney(44_900, { trimZeroCents: false })).toBe("$449.00");
  });

  it("parses typed amounts into cents and rejects junk", () => {
    expect(parseMoneyInput("349.5")).toBe(34_950);
    expect(parseMoneyInput("$1,299")).toBe(129_900);
    expect(parseMoneyInput("12.345")).toBeNull();
    expect(parseMoneyInput("abc")).toBeNull();
  });

  it("round-trips cents to a decimal string", () => {
    expect(centsToDecimalString(6_900)).toBe("69.00");
  });

  it("computes whole-percent discounts only when the original price is higher", () => {
    expect(discountPercent(24_900, 29_900)).toBe(17);
    expect(discountPercent(24_900, 24_900)).toBeNull();
    expect(discountPercent(24_900, null)).toBeNull();
  });
});
