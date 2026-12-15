"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import { PerspectiveCamera, type Group } from "three";

import { collectFitPoints, type CameraPose, type ViewPreset } from "../stage/camera-fit";
import { createPose, OrbitRig, poseFromFit, type OrbitPose } from "../stage/orbit-rig";
import type { RigYawSource } from "../stage/studio-lighting";
import { widenFov } from "../viewer/lens";
import { HERO_LENS_WIDEN } from "../hero/hero-frame";
import { TURN_FOLLOW_TIME, TURN_MAX_FRAME_DELTA, type TurnChannel } from "./turn-channel";
import { createTurnFraming, createTurnPose, turnPose, type TurnFraming } from "./turn-framing";

/** Frames drawn on the first pose before the canvas counts as ready (shadows, environment, uploads). */
const READY_FRAMES = 3;
/** Runs before the lighting rig and the shadows read the camera (lower priorities run first). */
const RIG_PRIORITY = -1;

interface RigState {
  framing: TurnFraming;
  rig: OrbitRig;
  pose: CameraPose;
  goal: OrbitPose;
  /** The still's lens, widened so the canvas reaches past the still on every side. */
  fov: number;
  frames: number;
}

export interface TurnRigOptions {
  root: RefObject<Group | null>;
  /** The family's hero preset: the poster and the heading θ is measured from. */
  preset: ViewPreset;
  /** Stage radius once the model is measured (as the still renderer measures it), null before. */
  radius: number | null;
  /** The page's goal (written by the scroll driver), and where this canvas leaves its invalidate. */
  channelRef: RefObject<TurnChannel>;
  rigYawRef: RigYawSource;
  /** The first pose has been drawn and settled: the canvas may be shown. */
  onReady: () => void;
}

/**
 * The camera of One turn. It reads the scroll's goal from the channel every frame, places it with
 * the turn framing (turnPose) and springs after it with OrbitRig's critically damped springs, the
 * same feel as every other live camera. The lights follow the camera one to one (rigYaw), so every
 * angle is lit as the stills are. Frames are drawn only while the camera moves: the driver asks
 * for one when the goal changes, and the rig keeps asking until the springs settle.
 */
export function useTurnRig({ root, preset, radius, channelRef, rigYawRef, onReady }: TurnRigOptions): void {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const rigState = useRef<RigState | null>(null);

  // The page's scroll driver asks this canvas for frames through the channel while it is mounted.
  useEffect(() => {
    const channel = channelRef.current;
    channel.invalidate = invalidate;
    invalidate();
    return () => {
      if (channel.invalidate === invalidate) channel.invalidate = null;
    };
  }, [channelRef, invalidate]);

  useFrame((_, rawDelta) => {
    const object = root.current;
    if (!object || radius === null || !(camera instanceof PerspectiveCamera)) {
      invalidate();
      return;
    }
    const delta = Math.min(rawDelta, TURN_MAX_FRAME_DELTA);
    let state = rigState.current;
    const isFirstFrame = state === null;
    if (!state) {
      // The model's own sample and the stage radius, exactly as the still was framed (frameModel).
      const framing = createTurnFraming(collectFitPoints(object), radius, preset, 1);
      state = { framing, rig: new OrbitRig(), pose: createTurnPose(), goal: createPose(), fov: widenFov(preset.fov, HERO_LENS_WIDEN), frames: 0 };
      rigState.current = state;
    }

    const channel = channelRef.current;
    turnPose(state.framing, preset.azimuth + channel.theta, channel.elevation, channel.posterWeight, state.pose);
    poseFromFit(state.pose, state.goal);
    state.goal.fov = state.fov;
    // The first frame lands on the scroll's pose at once: a reload mid-turn opens on its angle.
    if (isFirstFrame) state.rig.snap(state.goal);
    else state.rig.setGoal(state.goal);
    const isMoving = state.rig.step(delta, TURN_FOLLOW_TIME);
    state.rig.apply(camera, radius);
    rigYawRef.current = state.rig.azimuth;

    if (state.frames < READY_FRAMES) {
      state.frames += 1;
      if (state.frames === READY_FRAMES) onReady();
    }
    if (isMoving || state.frames < READY_FRAMES) invalidate();
  }, RIG_PRIORITY);
}
