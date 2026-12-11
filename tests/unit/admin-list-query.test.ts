import { describe, expect, it } from "vitest";

import { LIST_SEARCH_MAX_LENGTH, normalizeSearchText } from "@/components/admin/kit/list-query";

/**
 * The search box of the admin lists (orders, coupons, newsletter). Its text reaches `contains`
 * filters, and PostgreSQL refuses U+0000 in a text value, so control characters become spaces.
 */
describe("admin list search text", () => {
  it("collapses whitespace and caps the length", () => {
    expect(normalizeSearchText("  SOT-7K4P2Q \t ")).toBe("SOT-7K4P2Q");
    expect(normalizeSearchText(undefined)).toBe("");
    expect(normalizeSearchText("x".repeat(LIST_SEARCH_MAX_LENGTH + 20))).toHaveLength(LIST_SEARCH_MAX_LENGTH);
  });

  it("turns control characters into spaces", () => {
    expect(normalizeSearchText("ada\u0000lovelace")).toBe("ada lovelace");
    expect(normalizeSearchText("\u0000")).toBe("");
    expect(normalizeSearchText("a\u0001b\u007fc\u009fd")).toBe("a b c d");
  });
});
