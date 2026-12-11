import { describe, expect, it } from "vitest";

import { normalizeSearchQuery, normalizeSearchText, tokenizeSearchQuery } from "@/domain/catalog";

/**
 * Search text normalisation. Control characters separate words like spaces and never reach the
 * database: PostgreSQL refuses U+0000 in a text value, and "?q=%00" used to fail the product query
 * of the search, shop, category and collection pages and of the suggestions API.
 */
describe("search text normalisation", () => {
  it("lowercases, strips diacritics and collapses whitespace", () => {
    expect(normalizeSearchText("  Söttö   ONE\t")).toBe("sotto one");
    expect(normalizeSearchText("Tai nghe chống ồn")).toBe("tai nghe chong on");
  });

  it("turns control characters into spaces", () => {
    expect(normalizeSearchText("sotto\u0000one")).toBe("sotto one");
    expect(normalizeSearchText("\u0000")).toBe("");
    expect(normalizeSearchText("a\u0001b\u001fc\u007fd\u0085e\u009ff")).toBe("a b c d e f");
    expect(normalizeSearchQuery("\u0000\u0000walnut\u0000")).toBe("walnut");
  });

  it("never leaves a control character in a token", () => {
    expect(tokenizeSearchQuery("\u0000")).toEqual([]);
    expect(tokenizeSearchQuery("sotto\u0000one")).toEqual(["sotto", "one"]);
    for (let code = 0; code <= 0x9f; code += 1) {
      if (code > 0x1f && code < 0x7f) continue;
      for (const token of tokenizeSearchQuery(`x${String.fromCharCode(code)}y`)) {
        expect(token, `U+${code.toString(16).padStart(4, "0")}`).toMatch(/^[^\p{Cc}]+$/u);
      }
    }
  });
});
