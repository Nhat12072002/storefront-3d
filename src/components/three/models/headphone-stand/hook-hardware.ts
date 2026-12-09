import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { mergeParts } from "../../geometry/parts";
import { buildKnob } from "../shared/knob-geometry";
import { HOOK, type HookLayout } from "./hook-layout";

/**
 * Turned hardware of the desk hook, all lathes round +Y: the clamp screw with its thumb wheel and
 * pressure pad, the threaded boss under the lower jaw and the arm's pivot washer and bolt head.
 */
const HARDWARE = {
  threadMajor: 0.004,
  threadMinor: 0.0035,
  /** M8 fine pitch: at product distance the rings read as a thread. */
  threadPitch: 0.00125,
  collarRadius: 0.0056,
  collarHeight: 0.0028,
  wheelChamfer: 0.0012,
  wheelRidges: 36,
  wheelRidgeDepth: 0.00035,
  /** The knurl stops short of the top and leaves a smooth machined collar. */
  wheelKnurlShare: 0.72,
  bossRadius: 0.0058,
  bossHeight: 0.0055,
  bossChamfer: 0.0008,
  padRadius: 0.0095,
  padHeight: 0.0028,
  padFaceRadius: 0.0084,
  padFace: 0.0015,
  washerRadius: 0.0068,
  boltRadius: 0.0045,
  boltHeight: 0.0026,
  /** Parts that meet sink into each other by this much, so no seam shows light. */
  embed: 0.0003,
} as const;

const SMALL_SEGMENTS = 40;
const LATHE_SEGMENTS = 72;

function place(geometry: BufferGeometry, x: number, y: number): BufferGeometry {
  return geometry.translate(x, y, 0);
}

function threadProfile(from: number, to: number): LathePoint[] {
  const { threadMajor: major, threadMinor: minor, threadPitch: pitch } = HARDWARE;
  const points: LathePoint[] = [
    [0, from],
    [minor, from],
  ];
  const turns = Math.floor((to - from) / pitch);
  for (let turn = 0; turn < turns; turn += 1) {
    const y = from + turn * pitch;
    points.push([minor, y + pitch * 0.12], [major, y + pitch * 0.42], [major, y + pitch * 0.58], [minor, y + pitch * 0.88]);
  }
  points.push([minor, to], [0, to]);
  return points;
}

function bossProfile(top: number): LathePoint[] {
  const { bossRadius: radius, bossHeight: height, bossChamfer: chamfer } = HARDWARE;
  const bottom = top - height;
  return [
    [0, bottom],
    [radius - chamfer, bottom],
    [radius, bottom + chamfer],
    [radius, top + HOOK.plate / 4],
    [0, top + HOOK.plate / 4],
  ];
}

export interface HookHardware {
  /** Threaded boss welded under the lower jaw: part of the clamp. */
  boss: BufferGeometry;
  /** Thumb wheel, pressure pad and pivot washer: the accent metal. */
  fittings: BufferGeometry;
  /** Screw, its collar and the pivot bolt head. */
  steel: BufferGeometry;
  /** Rubber face of the pressure pad. */
  padFace: BufferGeometry;
}

export function buildHookHardware(layout: HookLayout): HookHardware {
  const { embed } = HARDWARE;
  const x = HOOK.screwX;
  const jawTop = layout.lowerJawTop;
  const tabTop = HOOK.lowerJaw - HOOK.washer;
  const tabBottom = tabTop - HOOK.armThickness;
  const wheel = buildKnob({
    radius: HOOK.wheelRadius,
    height: HOOK.wheelHeight,
    chamfer: HARDWARE.wheelChamfer,
    ridges: HARDWARE.wheelRidges,
    ridgeDepth: HARDWARE.wheelRidgeDepth,
    knurlShare: HARDWARE.wheelKnurlShare,
  });
  const pad = buildLathe(roundedDiscProfile(HARDWARE.padRadius, HARDWARE.padHeight, 0.0009), LATHE_SEGMENTS);
  const washer = buildLathe(roundedDiscProfile(HARDWARE.washerRadius, HOOK.washer + 2 * embed, 0.0004), LATHE_SEGMENTS);
  const thread = buildLathe(threadProfile(HOOK.wheelHeight + HARDWARE.collarHeight - embed, jawTop + embed), SMALL_SEGMENTS);
  const collar = buildLathe(roundedDiscProfile(HARDWARE.collarRadius, HARDWARE.collarHeight, 0.0006), SMALL_SEGMENTS);
  const bolt = buildLathe(roundedDiscProfile(HARDWARE.boltRadius, HARDWARE.boltHeight, 0.0011), SMALL_SEGMENTS);
  const padFace = buildLathe(roundedDiscProfile(HARDWARE.padFaceRadius, HARDWARE.padFace, 0.0006), LATHE_SEGMENTS);
  return {
    boss: place(buildLathe(bossProfile(HOOK.lowerJaw), LATHE_SEGMENTS), x, 0),
    fittings: mergeParts([place(wheel, x, 0), place(pad, x, jawTop - embed), place(washer, HOOK.pivotX, tabTop - embed)]),
    steel: mergeParts([place(thread, x, 0), place(collar, x, HOOK.wheelHeight - embed), place(bolt, HOOK.pivotX, tabBottom - HARDWARE.boltHeight + embed)]),
    padFace: place(padFace, x, jawTop + HARDWARE.padHeight - 2 * embed),
  };
}
