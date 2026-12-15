"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { MathUtils, PerspectiveCamera } from "three";

import { fitView, type ViewPreset } from "../stage/camera-fit";
import { createPose, lerpPose, OrbitRig, poseFromFit, stepSpring, type OrbitPose, type Spring } from "../stage/orbit-rig";
import { MAX_FRAME_DELTA } from "../stage/use-animated-explode";
import type { FitPoints } from "../stage/use-fit-measure";
import { ANATOMY_STORY, anatomyExplode, type AnatomyChannel } from "./anatomy-channel";

/**
 * Anatomy's camera and explode, driven by the plate's passage (AnatomyChannel). Every frame it
 * reads the scroll, eases the camera and the explode toward the storyboard's pose for it, and
 * leaves the explode in `explodeRef` for the model's parts, which read it later in the same frame:
 * the scrub never renders the model.
 *
 * Framing blends between two fits measured before the first frame (useFitMeasure):
 * - assembled: the angle still's own framing, for a square. The canvas is as tall as the still
 *   and keeps its lens, so the still's square sits in the middle of a wider plate unchanged;
 * - taken apart: the exploded model fitted to the whole plate, wide or square, so the layers can
 *   use its width.
 */

/** Runs before the parts read the explode and the lights read the camera (lower runs first). */
const RIG_PRIORITY = -1;
/** Frames drawn at rest before the canvas counts as ready (shadows, environment, uploads). */
const READY_FRAMES = 3;
const SETTLED = 1e-4;
/** The live view starts on the angle still (a long cross-fade) when the explode is below this. */
const MATCHED_EXPLODE = 0.01;

interface Framing {
  assembled: OrbitPose;
  exploded: OrbitPose;
}

function createFraming(points: FitPoints, preset: ViewPreset, aspect: number): Framing {
  const assembled = poseFromFit(fitView(points.assembled, preset, 1));
  const explodedPreset: ViewPreset = { ...preset, ...ANATOMY_STORY.exploded };
  const exploded = poseFromFit(fitView(points.exploded, explodedPreset, aspect));
  exploded.fov = assembled.fov;
  return { assembled, exploded };
}

interface RigState {
  rig: OrbitRig;
  goal: OrbitPose;
  explode: Spring;
  restFrames: number;
  isStarted: boolean;
  isReady: boolean;
}

export interface AnatomyRigOptions {
  /** Fit points of the model, assembled and exploded; null while measuring. */
  points: FitPoints | null;
  /** The assembled view: the family's angle preset (the still under the canvas). */
  preset: ViewPreset;
  channelRef: RefObject<AnatomyChannel>;
  /** Where the rig leaves the explode amount for the model's parts. */
  explodeRef: RefObject<number>;
  /** The camera's heading, for the lighting rig (radians, 1:1 with the camera). */
  rigYawRef: RefObject<number>;
  /** The first pose has been drawn and settled; `isMatched` when it is the still's own pose. */
  onReady: (isMatched: boolean) => void;
}

export function useAnatomyRig({ points, preset, channelRef, explodeRef, rigYawRef, onReady }: AnatomyRigOptions): void {
  const camera = useThree((state) => state.camera);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const invalidate = useThree((state) => state.invalidate);
  const aspect = height > 0 ? width / height : 1;
  const framing = useMemo(() => (points ? createFraming(points, preset, aspect) : null), [points, preset, aspect]);
  const state = useRef<RigState>({
    rig: new OrbitRig(),
    goal: createPose(),
    explode: { value: 0, velocity: 0 },
    restFrames: 0,
    isStarted: false,
    isReady: false,
  });

  // The page moves the progress and asks for a frame through the channel.
  useEffect(() => {
    const channel = channelRef.current;
    channel.invalidate = invalidate;
    invalidate();
    return () => {
      channel.invalidate = null;
    };
  }, [channelRef, invalidate]);

  // A new framing (the plate changed shape) draws a frame for it.
  useEffect(() => invalidate(), [framing, invalidate]);

  useFrame((_, rawDelta) => {
    if (!framing || !points || !(camera instanceof PerspectiveCamera)) return;
    const current = state.current;
    const delta = Math.min(rawDelta, MAX_FRAME_DELTA);
    const explodeGoal = anatomyExplode(channelRef.current.progress);
    lerpPose(framing.assembled, framing.exploded, explodeGoal, current.goal);

    if (!current.isStarted) {
      // The first frame lands where the scroll already is (a reload, a jump back): no glide in.
      current.isStarted = true;
      current.rig.snap(current.goal);
      current.explode.value = explodeGoal;
      current.explode.velocity = 0;
    }
    current.rig.setGoal(current.goal);
    const isTurning = current.rig.step(delta, ANATOMY_STORY.followTime);
    current.rig.apply(camera, points.radius);
    rigYawRef.current = current.rig.azimuth;

    stepSpring(current.explode, explodeGoal, ANATOMY_STORY.followTime, delta);
    const isOpening = Math.abs(current.explode.value - explodeGoal) > SETTLED || Math.abs(current.explode.velocity) > SETTLED;
    explodeRef.current = isOpening ? MathUtils.clamp(current.explode.value, 0, 1) : explodeGoal;

    if (!current.isReady) {
      current.restFrames += 1;
      if (current.restFrames >= READY_FRAMES) {
        current.isReady = true;
        onReady(explodeRef.current < MATCHED_EXPLODE);
      }
    }
    if (!current.isReady || isTurning || isOpening) invalidate();
  }, RIG_PRIORITY);
}
