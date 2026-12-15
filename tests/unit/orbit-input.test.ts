import { describe, expect, it, vi } from "vitest";

import { coastTurn, createOrbitInput, handleOrbitKey, MAX_TURN, nearestTurn, snapToDetent } from "@/components/three/product-stage/use-orbit-input";
import { startTurnOnce, stepTurnOnce, TURN_ONCE_SECONDS, turnOnceVelocity } from "@/components/three/viewer/turn-once";

// The input is plain data; only its binding hook needs a canvas, and these tests never call it.
vi.mock("@react-three/fiber", () => ({ useThree: () => undefined }));

const DEG = Math.PI / 180;

/** The turn in whole degrees (floating error aside). */
function degrees(radians: number): number {
  return Math.round((radians / DEG) * 1e6) / 1e6;
}

/** An input with room to tilt, as the camera writes it every frame. */
function orbitInput(turnLimit?: number | null) {
  const input = createOrbitInput(turnLimit === undefined ? {} : { turnLimit });
  input.elevationRange[0] = -20 * DEG;
  input.elevationRange[1] = 34 * DEG;
  return input;
}

describe("turn limit", () => {
  it("keeps every viewer but the product page's within 150° of its framed view", () => {
    const input = orbitInput();
    expect(input.turnLimit).toBe(MAX_TURN);
    for (let press = 0; press < 13; press += 1) handleOrbitKey(input, "ArrowLeft");
    expect(degrees(input.azimuth)).toBe(150);
    for (let press = 0; press < 30; press += 1) handleOrbitKey(input, "ArrowRight");
    expect(degrees(input.azimuth)).toBe(-150);
  });

  it("turns all the way round without one", () => {
    const input = orbitInput(null);
    for (let press = 0; press < 13; press += 1) handleOrbitKey(input, "ArrowLeft");
    expect(degrees(input.azimuth)).toBe(195);
    for (let press = 0; press < 13; press += 1) handleOrbitKey(input, "ArrowLeft");
    expect(degrees(input.azimuth)).toBe(390);
  });

  it("stops a fling at the limit, and lets it run on without one", () => {
    const limited = orbitInput();
    limited.azimuth = 140 * DEG;
    limited.velocity = 6;
    while (coastTurn(limited, 1 / 60, false));
    expect(degrees(limited.azimuth)).toBe(150);

    const free = orbitInput(null);
    free.azimuth = 140 * DEG;
    free.velocity = 6;
    while (coastTurn(free, 1 / 60, false));
    expect(degrees(free.azimuth)).toBeGreaterThan(200);
  });
});

describe("surface keys", () => {
  it("turn 15° with an arrow, 45° with Shift and 90° with PageUp and PageDown", () => {
    const input = orbitInput(null);
    handleOrbitKey(input, "ArrowLeft");
    expect(degrees(input.azimuth)).toBe(15);
    handleOrbitKey(input, "ArrowLeft", true);
    expect(degrees(input.azimuth)).toBe(60);
    handleOrbitKey(input, "ArrowRight", true);
    expect(degrees(input.azimuth)).toBe(15);
    handleOrbitKey(input, "PageUp");
    expect(degrees(input.azimuth)).toBe(105);
    handleOrbitKey(input, "PageDown");
    handleOrbitKey(input, "PageDown");
    expect(degrees(input.azimuth)).toBe(-75);
  });

  it("show the back with End and the framed view with Home, the short way round, level again", () => {
    const input = orbitInput(null);
    handleOrbitKey(input, "ArrowUp");
    handleOrbitKey(input, "End");
    expect(degrees(input.azimuth)).toBe(180);
    expect(input.elevation).toBe(0);

    // Two turns and a bit on, neither key unwinds the turns already made.
    input.azimuth = 760 * DEG;
    handleOrbitKey(input, "Home");
    expect(degrees(input.azimuth)).toBe(720);
    input.azimuth = 760 * DEG;
    handleOrbitKey(input, "End");
    expect(degrees(input.azimuth)).toBe(900);
  });

  it("tilt within the camera's range and stop a fling", () => {
    const input = orbitInput(null);
    input.velocity = 3;
    for (let press = 0; press < 10; press += 1) handleOrbitKey(input, "ArrowUp");
    expect(degrees(input.elevation)).toBe(34);
    expect(input.velocity).toBe(0);
  });

  it("leave other keys to the page", () => {
    const input = orbitInput(null);
    expect(handleOrbitKey(input, "Tab")).toBe(false);
    expect(handleOrbitKey(input, "a")).toBe(false);
    expect(input.azimuth).toBe(0);
  });

  it("show the back of a limited viewer only as far as its limit", () => {
    const input = orbitInput();
    handleOrbitKey(input, "End");
    expect(degrees(input.azimuth)).toBe(150);
  });
});

describe("detents", () => {
  it("settle a turn within 5° of a whole eighth onto it, measured on the product", () => {
    const input = orbitInput(null);
    // The framed view stands at -28° (the TT-1's front still): 85° of turn rests at 57°.
    input.baseAzimuth = -28 * DEG;
    input.azimuth = 68 * DEG;
    expect(snapToDetent(input)).toBe(true);
    expect(degrees(input.baseAzimuth + input.azimuth)).toBe(45);

    input.azimuth = (90 + 28 + 5) * DEG;
    expect(snapToDetent(input)).toBe(true);
    expect(degrees(input.baseAzimuth + input.azimuth)).toBe(90);

    input.azimuth = (180 + 28 - 5) * DEG;
    expect(snapToDetent(input)).toBe(true);
    expect(degrees(input.baseAzimuth + input.azimuth)).toBe(180);
  });

  it("leave a turn 6° away where it is", () => {
    const input = orbitInput(null);
    input.azimuth = 96 * DEG;
    expect(snapToDetent(input)).toBe(false);
    expect(degrees(input.azimuth)).toBe(96);
    input.azimuth = -51 * DEG;
    expect(snapToDetent(input)).toBe(false);
    expect(degrees(input.azimuth)).toBe(-51);
  });

  it("only exist without a turn limit", () => {
    const input = orbitInput();
    input.azimuth = 92 * DEG;
    expect(snapToDetent(input)).toBe(false);
    expect(degrees(input.azimuth)).toBe(92);
  });

  it("catch a fling when its coast ends", () => {
    const input = orbitInput(null);
    input.azimuth = 87 * DEG;
    input.velocity = 0.1;
    let frames = 0;
    while (coastTurn(input, 1 / 60, false)) frames += 1;
    expect(frames).toBeGreaterThan(10);
    expect(degrees(input.azimuth)).toBe(90);
    expect(input.velocity).toBe(0);
  });

  it("catch a fling at once under reduced motion", () => {
    const input = orbitInput(null);
    input.azimuth = 47 * DEG;
    input.velocity = 4;
    expect(coastTurn(input, 1 / 60, true)).toBe(false);
    expect(degrees(input.azimuth)).toBe(45);
  });
});

describe("nearestTurn", () => {
  it("finds the same side the short way round", () => {
    expect(degrees(nearestTurn(0, 10 * DEG))).toBe(0);
    expect(degrees(nearestTurn(0, 350 * DEG))).toBe(360);
    expect(degrees(nearestTurn(90 * DEG, -200 * DEG))).toBe(-270);
    expect(degrees(nearestTurn(Math.PI, 0))).toBe(180);
  });
});

describe("Turn once", () => {
  it("makes one revolution in 12 s and ends exactly where it began, a turn on", () => {
    const turn = startTurnOnce(-0.5);
    let frames = 0;
    while (stepTurnOnce(turn, 1 / 60)) frames += 1;
    expect(TURN_ONCE_SECONDS).toBe(12);
    expect(frames).toBeGreaterThanOrEqual(12 * 60 - 2);
    expect(frames).toBeLessThanOrEqual(12 * 60);
    expect(turn.azimuth).toBeCloseTo(-0.5 + 2 * Math.PI, 12);
  });

  it("starts and lands without a jolt, fastest halfway", () => {
    const turn = startTurnOnce(0);
    expect(turnOnceVelocity(turn)).toBe(0);
    stepTurnOnce(turn, TURN_ONCE_SECONDS / 2);
    expect(degrees(turn.azimuth)).toBe(180);
    const halfway = turnOnceVelocity(turn);
    stepTurnOnce(turn, 1);
    expect(turnOnceVelocity(turn)).toBeLessThan(halfway);
    stepTurnOnce(turn, TURN_ONCE_SECONDS);
    expect(turnOnceVelocity(turn)).toBe(0);
  });
});
