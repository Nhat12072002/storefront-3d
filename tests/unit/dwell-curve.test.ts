import { describe, expect, it } from "vitest";

import { TURN_STOPS } from "@/components/home/turn/turn-config";
import { adjacentStopTheta, progressForTheta, sampleTurn, smootherstep, type TurnSample } from "@/components/three/turn/dwell-curve";

/**
 * One turn's curve from scroll progress to angle (spec 2.2): it rests at each stop, moves between
 * stops with smootherstep, switches chapters at each move's midpoint and starts and ends on the
 * poster framing.
 */

const STEPS = 4000;

function sampleAt(progress: number): TurnSample {
  return { ...sampleTurn(progress, TURN_STOPS) };
}

/** The progress ranges where the turn rests, from the storyboard. */
const DWELLS = [
  [0, 0.06],
  [0.205, 0.285],
  [0.43, 0.51],
  [0.655, 0.735],
  [0.88, 1],
] as const;

describe("sampleTurn", () => {
  it("turns once, from 0° at the top of the track to 360° at its end", () => {
    expect(sampleAt(0).theta).toBe(0);
    expect(sampleAt(1).theta).toBe(360);
    expect(sampleAt(-0.5).theta).toBe(0);
    expect(sampleAt(1.5).theta).toBe(360);
  });

  it("never turns back while the visitor scrolls down", () => {
    let previous = -Infinity;
    for (let step = 0; step <= STEPS; step += 1) {
      const { theta } = sampleAt(step / STEPS);
      expect(theta).toBeGreaterThanOrEqual(previous);
      previous = theta;
    }
  });

  it("holds the stop's angle and elevation through each dwell", () => {
    DWELLS.forEach(([start, end], index) => {
      const stop = TURN_STOPS[index];
      for (let step = 0; step <= 20; step += 1) {
        const sample = sampleAt(start + ((end - start) * step) / 20);
        expect(sample.theta).toBeCloseTo(stop.theta, 9);
        expect(sample.elevation).toBeCloseTo(stop.elevation, 9);
        expect(sample.chapter).toBe(index);
      }
    });
  });

  it("is continuous: no jump between neighbouring scroll positions", () => {
    const step = 1 / STEPS;
    // The steepest point of a smootherstep move is 1.875 times its average slope.
    const moveLength = 0.145;
    const largestJump = (90 / moveLength) * 1.875 * step * 1.01;
    for (let index = 0; index < STEPS; index += 1) {
      const a = sampleAt(index * step);
      const b = sampleAt((index + 1) * step);
      expect(Math.abs(b.theta - a.theta)).toBeLessThanOrEqual(largestJump);
      expect(Math.abs(b.elevation - a.elevation)).toBeLessThanOrEqual(largestJump);
      expect(Math.abs(b.posterWeight - a.posterWeight)).toBeLessThanOrEqual(1.875 * (step / moveLength) * 1.01);
    }
  });

  it("switches chapter at each move's midpoint, at 45°, 135°, 225° and 315°", () => {
    let previous = 0;
    for (let step = 0; step <= STEPS; step += 1) {
      const sample = sampleAt(step / STEPS);
      if (sample.chapter !== previous) {
        expect(sample.chapter).toBe(previous + 1);
        expect(sample.theta).toBeGreaterThanOrEqual(previous * 90 + 45 - 0.5);
        expect(sample.theta).toBeLessThanOrEqual(previous * 90 + 45 + 0.5);
        previous = sample.chapter;
      }
    }
    expect(previous).toBe(TURN_STOPS.length - 1);
    // Exactly at the midpoint of the first move the angle is 45°.
    expect(sampleAt((0.06 + 0.205) / 2).theta).toBeCloseTo(45, 9);
  });

  it("frames the poster in the first and last dwells and the turn in the middle ones", () => {
    DWELLS.forEach(([start, end], index) => {
      const expected = index === 0 || index === DWELLS.length - 1 ? 1 : 0;
      expect(sampleAt(start).posterWeight).toBeCloseTo(expected, 9);
      expect(sampleAt((start + end) / 2).posterWeight).toBe(expected);
      expect(sampleAt(end).posterWeight).toBeCloseTo(expected, 9);
    });
    // Between them it eases: halfway through the first move it is half way off the poster.
    expect(sampleAt((0.06 + 0.205) / 2).posterWeight).toBeCloseTo(0.5, 9);
  });
});

describe("progressForTheta", () => {
  it("round-trips any angle a move passes through", () => {
    for (let step = 0; step <= STEPS; step += 1) {
      const progress = step / STEPS;
      const isInDwell = DWELLS.some(([start, end]) => progress >= start - 1e-9 && progress <= end + 1e-9);
      if (isInDwell) continue;
      const { theta } = sampleAt(progress);
      expect(sampleAt(progressForTheta(theta, TURN_STOPS)).theta).toBeCloseTo(theta, 2);
      expect(Math.abs(sampleAt(progressForTheta(theta, TURN_STOPS)).theta - theta)).toBeLessThan(0.01);
    }
  });

  it("lands a stop's angle in the middle of its dwell", () => {
    expect(progressForTheta(0, TURN_STOPS)).toBeCloseTo(0.03, 9);
    expect(progressForTheta(90, TURN_STOPS)).toBeCloseTo(0.245, 9);
    expect(progressForTheta(180, TURN_STOPS)).toBeCloseTo(0.47, 9);
    expect(progressForTheta(270, TURN_STOPS)).toBeCloseTo(0.695, 9);
    expect(progressForTheta(360, TURN_STOPS)).toBeCloseTo(0.94, 9);
  });

  it("clamps angles outside the turn to its ends", () => {
    expect(progressForTheta(-30, TURN_STOPS)).toBe(progressForTheta(0, TURN_STOPS));
    expect(progressForTheta(400, TURN_STOPS)).toBe(progressForTheta(360, TURN_STOPS));
  });
});

describe("adjacentStopTheta", () => {
  it("steps to the next or previous stop, and stays at the ends", () => {
    expect(adjacentStopTheta(0, TURN_STOPS, 1)).toBe(90);
    expect(adjacentStopTheta(37, TURN_STOPS, 1)).toBe(90);
    expect(adjacentStopTheta(89.8, TURN_STOPS, 1)).toBe(180);
    expect(adjacentStopTheta(360, TURN_STOPS, 1)).toBe(360);
    expect(adjacentStopTheta(90, TURN_STOPS, -1)).toBe(0);
    expect(adjacentStopTheta(200, TURN_STOPS, -1)).toBe(180);
    expect(adjacentStopTheta(0, TURN_STOPS, -1)).toBe(0);
  });
});

describe("smootherstep", () => {
  it("eases from 0 to 1 with flat ends", () => {
    expect(smootherstep(0)).toBe(0);
    expect(smootherstep(1)).toBe(1);
    expect(smootherstep(0.5)).toBe(0.5);
    expect(smootherstep(0.001)).toBeLessThan(1e-7);
  });
});
