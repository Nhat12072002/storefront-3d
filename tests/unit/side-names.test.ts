import { describe, expect, it } from "vitest";

import { sideName, turnedToMessage, wrapDegrees } from "@/components/three/viewer/side-names";

/**
 * The words the live view's polite message uses for where it faces. Azimuth 0 looks at the front
 * and 90 at the product's right side; a face covers 30° either way, the corners the rest.
 */

describe("sideName", () => {
  it("names the eight headings of the design", () => {
    expect(sideName(0, 10)).toBe("Front");
    expect(sideName(45, 10)).toBe("Front right");
    expect(sideName(90, 10)).toBe("Right side");
    expect(sideName(135, 10)).toBe("Back right");
    expect(sideName(180, 10)).toBe("Back");
    expect(sideName(225, 10)).toBe("Back left");
    expect(sideName(270, 10)).toBe("Left side");
    expect(sideName(315, 10)).toBe("Front left");
  });

  it("calls the catalogue's front stills the front, and their opposites the back", () => {
    // TT-1 front at -28°, over-ear at 24°, earbuds at 16°; Back is the front plus 180°.
    expect(sideName(-28, 21)).toBe("Front");
    expect(sideName(24, 9)).toBe("Front");
    expect(sideName(16, 14)).toBe("Front");
    expect(sideName(152, 21)).toBe("Back");
    expect(sideName(204, 9)).toBe("Back");
  });

  it("gives a face 30° either way and the corners the rest", () => {
    expect(sideName(30, 0)).toBe("Front");
    expect(sideName(31, 0)).toBe("Front right");
    expect(sideName(59, 0)).toBe("Front right");
    expect(sideName(60, 0)).toBe("Right side");
    expect(sideName(330, 0)).toBe("Front");
    expect(sideName(329, 0)).toBe("Front left");
    expect(sideName(209.5, 0)).toBe("Back");
    expect(sideName(211, 0)).toBe("Back left");
  });

  it("reads any turn, past a full revolution or below zero", () => {
    expect(sideName(360 + 90, 0)).toBe("Right side");
    expect(sideName(-90, 0)).toBe("Left side");
    expect(sideName(-720 + 180, 0)).toBe("Back");
    expect(wrapDegrees(-28)).toBe(332);
    expect(wrapDegrees(725)).toBe(5);
  });

  it("says Top from 50° up, whatever the heading", () => {
    expect(sideName(90, 49)).toBe("Right side");
    expect(sideName(90, 50)).toBe("Top");
    expect(sideName(332, 55)).toBe("Top");
  });
});

describe("turnedToMessage", () => {
  it("is a sentence in sentence case", () => {
    expect(turnedToMessage(152, 21)).toBe("Turned to back");
    expect(turnedToMessage(90, 9)).toBe("Turned to right side");
    expect(turnedToMessage(135, 9)).toBe("Turned to back right");
    expect(turnedToMessage(0, 55)).toBe("Turned to top");
  });
});
