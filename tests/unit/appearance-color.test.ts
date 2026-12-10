import { describe, expect, it } from "vitest";

import {
  AA_NON_TEXT,
  AA_TEXT,
  adjustForContrast,
  bestTextOn,
  composite,
  contrastRatio,
  formatRatio,
  hexToOklch,
  hexToRgb,
  isDark,
  minContrast,
  normalizeHex,
  oklchToHex,
  relativeLuminance,
  rgbToHex,
  withLightness,
  type Hex,
} from "@/domain/appearance";

/**
 * The colour maths behind the contrast checks and the palette builder: WCAG 2.2 relative luminance
 * and contrast, compositing, and the OKLCH round trip the palette moves colours through. Reference
 * ratios are the ones WebAIM's checker prints for the same pairs.
 */

describe("hex colours", () => {
  it("normalises what a person types and refuses the rest", () => {
    expect(normalizeHex("#2456D6")).toBe("#2456d6");
    expect(normalizeHex("2456d6")).toBe("#2456d6");
    expect(normalizeHex("  #abc123 ")).toBe("#abc123");
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("#2456d")).toBeNull();
    expect(normalizeHex("#2456dg")).toBeNull();
    expect(normalizeHex("blue")).toBeNull();
  });

  it("round-trips through RGB", () => {
    expect(hexToRgb("#2456d6")).toEqual({ r: 36, g: 86, b: 214 });
    expect(rgbToHex({ r: 36, g: 86, b: 214 })).toBe("#2456d6");
    expect(rgbToHex({ r: 300, g: -4, b: 127.6 })).toBe("#ff0080");
  });
});

describe("WCAG contrast", () => {
  it("measures luminance at the ends of the scale", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#ffffff")).toBe(1);
  });

  it.each<[Hex, Hex, number]>([
    ["#000000", "#ffffff", 21],
    ["#ffffff", "#ffffff", 1],
    ["#767676", "#ffffff", 4.54],
    ["#777777", "#ffffff", 4.48],
    ["#2456d6", "#dfdedb", 4.66],
    ["#26251e", "#dfdedb", 11.43],
  ])("%s on %s is %s:1", (foreground, background, ratio) => {
    expect(contrastRatio(foreground, background)).toBeCloseTo(ratio, 1);
    expect(contrastRatio(background, foreground)).toBeCloseTo(ratio, 1);
  });

  it("never rounds a failing ratio up to a passing one", () => {
    expect(formatRatio(4.4999)).toBe("4.49");
    expect(formatRatio(4.5)).toBe("4.50");
    expect(formatRatio(21)).toBe("21.00");
  });

  it("measures the weakest of several grounds", () => {
    expect(minContrast("#26251e", ["#dfdedb", "#d3d2ce"])).toBeCloseTo(contrastRatio("#26251e", "#d3d2ce"), 6);
  });

  it("composites a translucent colour over its ground", () => {
    expect(composite("#ffffff", 0.5, "#000000")).toBe("#808080");
    expect(composite("#2456d6", 1, "#000000")).toBe("#2456d6");
    expect(composite("#2456d6", 0, "#dfdedb")).toBe("#dfdedb");
  });

  it("tells dark grounds from light ones", () => {
    expect(isDark("#26251e")).toBe(true);
    expect(isDark("#13295c")).toBe(true);
    expect(isDark("#dfdedb")).toBe(false);
    expect(bestTextOn("#13295c", "#f2f1ed", "#26251e")).toBe("#f2f1ed");
    expect(bestTextOn("#f2c14e", "#f2f1ed", "#26251e")).toBe("#26251e");
  });
});

describe("OKLCH", () => {
  it.each<Hex>(["#2456d6", "#dfdedb", "#26251e", "#cf3f1a", "#f2c14e", "#13295c", "#000000", "#ffffff"])(
    "round-trips %s within one step per channel",
    (hex) => {
      const back = hexToRgb(oklchToHex(hexToOklch(hex)));
      const original = hexToRgb(hex);
      expect(Math.abs(back.r - original.r)).toBeLessThanOrEqual(1);
      expect(Math.abs(back.g - original.g)).toBeLessThanOrEqual(1);
      expect(Math.abs(back.b - original.b)).toBeLessThanOrEqual(1);
    },
  );

  it("keeps out-of-gamut colours inside sRGB by giving up chroma, not hue", () => {
    const vivid = oklchToHex({ l: 0.7, c: 0.4, h: 140 });
    expect(vivid).toMatch(/^#[0-9a-f]{6}$/);
    expect(Math.abs(hexToOklch(vivid).h - 140)).toBeLessThan(6);
  });

  it("moves lightness and nothing else", () => {
    const lighter = withLightness("#2456d6", 0.8);
    expect(hexToOklch(lighter).l).toBeCloseTo(0.8, 1);
    expect(Math.abs(hexToOklch(lighter).h - hexToOklch("#2456d6").h)).toBeLessThan(4);
  });
});

describe("adjustForContrast", () => {
  it("leaves a colour alone when it already passes", () => {
    expect(adjustForContrast("#26251e", ["#dfdedb"], AA_TEXT, "darker")).toBe("#26251e");
  });

  it.each<[Hex, Hex, "darker" | "lighter"]>([
    ["#f2c14e", "#f6f5f1", "darker"],
    ["#7fa0ff", "#ffffff", "darker"],
    ["#2456d6", "#1a1917", "lighter"],
    ["#c4561c", "#13295c", "lighter"],
  ])("walks %s %s until it reads on %s", (hex, ground, direction) => {
    const adjusted = adjustForContrast(hex, [ground], AA_TEXT, direction);
    expect(contrastRatio(adjusted, ground)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it("meets the target on every ground it is given", () => {
    const grounds: Hex[] = ["#dfdedb", "#d3d2ce"];
    const adjusted = adjustForContrast("#8fa8f2", grounds, AA_NON_TEXT, "darker");
    expect(minContrast(adjusted, grounds)).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });
});
