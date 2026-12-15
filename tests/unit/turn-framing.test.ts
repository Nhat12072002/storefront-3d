import { describe, expect, it } from "vitest";

import { TURN_STOPS } from "@/components/home/turn/turn-config";
import { FAMILY_VIEW_PRESETS } from "@/components/three/models/registry";
import { fitView, pointsRadius, projectExtent, resolveViewPreset } from "@/components/three/stage/camera-fit";
import { framingPoints } from "@/components/three/stage/frame-model";
import { createTurnFraming, createTurnPose, turnPose } from "@/components/three/turn/turn-framing";

/**
 * One turn's framing (spec 2.3): the poster is exactly the hero still's framing, and the turn
 * framing keeps one distance all the way round with the whole product inside the fill.
 */

/** A stand-in for the TT-1: a 440 × 360 mm plinth, 125 mm tall, with a post standing off centre (the arm). */
function deckPoints(): Float32Array {
  const points: number[] = [];
  const [width, height, depth] = [0.44, 0.125, 0.36];
  const steps = 12;
  for (let i = 0; i <= steps; i += 1) {
    for (let j = 0; j <= steps; j += 1) {
      const u = i / steps - 0.5;
      const v = j / steps;
      const w = j / steps - 0.5;
      // Top, bottom, front, back, left and right faces.
      points.push(u * width, height, w * depth, u * width, 0.01, w * depth);
      points.push(u * width, v * height, depth / 2, u * width, v * height, -depth / 2);
      points.push(-width / 2, v * height, u * depth, width / 2, v * height, u * depth);
    }
  }
  // The arm post: right of the platter, toward the back, taller than the plinth.
  for (let step = 0; step <= 10; step += 1) points.push(0.15, height + (step / 10) * 0.05, -0.1);
  return new Float32Array(points);
}

const POINTS = deckPoints();
const RADIUS = pointsRadius(POINTS);
const HERO = resolveViewPreset("hero", FAMILY_VIEW_PRESETS.turntable);
const ASPECT = 1;
const ELEVATIONS = [12, 21, 30];
const AZIMUTHS = Array.from({ length: 72 }, (_, index) => HERO.azimuth + index * 5);
/** Room for the sampled sweep: its 72-sided rings sit a hair inside the true circle. */
const SAMPLING_SLACK = 0.004;

describe("turn framing", () => {
  const framing = createTurnFraming(POINTS, RADIUS, HERO, ASPECT);

  it("keeps every point of the product inside the fill at every azimuth", () => {
    const pose = createTurnPose();
    for (const elevation of ELEVATIONS) {
      for (const azimuth of AZIMUTHS) {
        turnPose(framing, azimuth, elevation, 0, pose);
        const extent = projectExtent(POINTS, pose, ASPECT);
        const reach = Math.max(-extent.minX, extent.maxX, -extent.minY, extent.maxY);
        expect(reach).toBeLessThanOrEqual(HERO.fill + SAMPLING_SLACK);
      }
    }
  });

  it("keeps one distance all the way round, so the product never breathes", () => {
    const pose = createTurnPose();
    for (const elevation of ELEVATIONS) {
      turnPose(framing, AZIMUTHS[0], elevation, 0, pose);
      const distance = pose.distance;
      for (const azimuth of AZIMUTHS) {
        turnPose(framing, azimuth, elevation, 0, pose);
        expect(pose.distance).toBeCloseTo(distance, 9);
      }
    }
  });

  it("turns the aim with the camera: the product sits in the same place in every frame", () => {
    const pose = createTurnPose();
    const extents = AZIMUTHS.map((azimuth) => projectExtent(framing.sweep, turnPose(framing, azimuth, 21, 0, pose), ASPECT));
    for (const extent of extents) {
      expect(extent.minX).toBeCloseTo(extents[0].minX, 2);
      expect(extent.maxY).toBeCloseTo(extents[0].maxY, 2);
    }
  });

  it("blends between whole degrees of elevation without a step", () => {
    const pose = createTurnPose();
    const at = (elevation: number) => turnPose(framing, 40, elevation, 0, pose).distance;
    const low = at(20);
    const high = at(21);
    expect(at(20.5)).toBeCloseTo((low + high) / 2, 9);
  });

  it("is exactly the hero still's framing at posterWeight 1", () => {
    const still = fitView(framingPoints(POINTS, RADIUS), HERO, 1);
    const pose = turnPose(framing, HERO.azimuth, HERO.elevation, 1, createTurnPose());
    expect(pose.position.distanceTo(still.position)).toBeLessThan(1e-9);
    expect(pose.target.distanceTo(still.target)).toBeLessThan(1e-9);
    expect(pose.distance).toBeCloseTo(still.distance, 12);
    expect(pose.azimuth).toBeCloseTo(still.azimuth, 12);
    expect(pose.elevation).toBeCloseTo(still.elevation, 12);
    expect(pose.fov).toBe(still.fov);
    expect(pose.near).toBeCloseTo(still.near, 12);
    expect(pose.far).toBeCloseTo(still.far, 12);
  });

  it("starts and ends the scroll on the poster: the first and last stops sit at the hero elevation", () => {
    expect(TURN_STOPS[0].elevation).toBe(HERO.elevation);
    expect(TURN_STOPS[TURN_STOPS.length - 1].elevation).toBe(HERO.elevation);
  });
});
