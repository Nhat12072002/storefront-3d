"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { MathUtils, PerspectiveCamera, Vector3, type Group } from "three";

import type { ModelDescriptor } from "@/lib/three/model-descriptor";

import type { StageQuality } from "../canvas/use-stage-quality";
import { FAMILY_VIEW_PRESETS, ProductModel } from "../models";
import { resolveViewPreset, type CameraPose, type ViewPreset } from "../stage/camera-fit";
import { frameModel } from "../stage/frame-model";
import { createPose, OrbitRig, poseFromFit, stepSpring, type OrbitPose, type Spring } from "../stage/orbit-rig";
import { StudioStage } from "../stage/studio-stage";
import type { RigYawSource } from "../stage/studio-lighting";
import { MAX_FRAME_DELTA } from "../stage/use-animated-explode";
import { useModelRadius } from "../stage/use-model-bounds";
import { widenFov } from "../viewer/lens";
import { anchorCallouts, projectToStill, type CalloutAnchor } from "./callout-anchors";
import { HERO_LENS_WIDEN, type CalloutPoint } from "./hero-frame";
import { calloutOpacity, createHeroMotionInput, exitExplode, HERO_MOTION, heroGoal, type HeroMotionInput } from "./hero-motion";
import { useHeroInput } from "./use-hero-input";

/**
 * The live home hero: the flagship on the studio stage, framed exactly like its hero still (same
 * view preset, same square frame, same lighting rig turned with the camera), so the first frame
 * is the picture the page already shows. After the cross-fade the choreography of hero-motion
 * takes over: drift, a turn toward the pointer, and a turn that opens the cups as the hero leaves.
 * The opening goes through an explode ref the model reads every frame, so it never renders the
 * model again.
 * Frames are drawn only while something moves, slow motion (the drift) on every other refresh of
 * the screen, where it still moves well under a pixel a frame; paused and settled, the loop stops.
 * The framing is measured while the canvas is still hidden, spread over its first frames (the fit,
 * then one callout anchor a frame), so no frame of the boot becomes a long task.
 */

const DEG = Math.PI / 180;
/** Stage size for the first frame, before the model has been measured (as the still renderer). */
const INITIAL_RADIUS = 0.15;
/** Frames drawn in the resting pose before the canvas counts as ready (shadows, environment, uploads). */
const READY_FRAMES = 3;
/** Seconds the motion takes to settle when paused (faster than it fades in). */
const SETTLE_TIME = 0.45;
const EXPLODE_FOLLOW_TIME = 0.42;
const SETTLED = 1e-4;
/** Below this the drift counts as stopped. */
const MOTION_FLOOR = 2e-3;
/** Smallest callout move written to the page, CSS pixels. */
const CALLOUT_EPSILON = 0.05;
/** Smallest callout fade step written to the page. */
const OPACITY_EPSILON = 0.004;
/** Runs before the lighting rig and the shadows read the camera (lower priorities run first). */
const RIG_PRIORITY = -1;
/** Orbit speed, radians a second, above which every refresh is drawn (the drift peaks near 1.3°/s). */
const QUICK_SPEED = 2.5 * DEG;

interface RigState {
  /** The still's framing: the camera the callouts are anchored from. */
  fit: CameraPose;
  rest: OrbitPose;
  goal: OrbitPose;
  rig: OrbitRig;
  radius: number;
  /** One per callout once anchored; filled one a frame, then the callouts follow the model. */
  anchors: CalloutAnchor[];
  /** Offsets last written to each callout layer (x, y pairs). */
  offsets: Float32Array;
  /** Opacity last written to the callout layers. */
  calloutOpacity: number;
  /** 0..1: how much of the drift and pointer turn applies. */
  amount: Spring;
  explode: Spring;
  driftTime: number;
  restFrames: number;
  /** Camera position of the last frame, for the orbit speed. */
  previousPosition: Vector3;
}

function createRigState(object: Group, preset: ViewPreset, radius: number, calloutCount: number): RigState {
  // The still is a square: frame the model for a square, then widen the lens around it.
  const fit = frameModel(object, preset, 1);
  const rest = poseFromFit(fit);
  // The lens of the still, widened so the canvas bleeds past the still on every side.
  rest.fov = widenFov(fit.fov, HERO_LENS_WIDEN);
  const rig = new OrbitRig();
  rig.snap(rest);
  return {
    fit,
    rest,
    goal: createPose(),
    rig,
    radius,
    anchors: [],
    offsets: new Float32Array(calloutCount * 2),
    calloutOpacity: 1,
    amount: { value: 0, velocity: 0 },
    explode: { value: 0, velocity: 0 },
    driftTime: 0,
    restFrames: 0,
    previousPosition: new Vector3(),
  };
}

const scratchWorld = new Vector3();
const scratchPoint = { x: 0, y: 0 };

/**
 * Moves each callout layer by how far its anchor moved from the still, in CSS pixels, and fades
 * the layers with the exit.
 */
function trackCallouts(state: RigState, camera: PerspectiveCamera, frameWidth: number, opacity: number, layers: Array<HTMLElement | null>) {
  const side = frameWidth / HERO_LENS_WIDEN;
  const isFading = Math.abs(opacity - state.calloutOpacity) >= OPACITY_EPSILON || (opacity !== state.calloutOpacity && (opacity === 0 || opacity === 1));
  if (isFading) state.calloutOpacity = opacity;
  state.anchors.forEach((anchor, index) => {
    const layer = layers[index];
    if (!layer) return;
    if (isFading) {
      if (opacity === 1) layer.style.removeProperty("opacity");
      else layer.style.opacity = opacity.toFixed(3);
    }
    if (opacity === 0) return;
    anchor.object.updateWorldMatrix(true, false);
    anchor.object.localToWorld(scratchWorld.copy(anchor.local));
    projectToStill(scratchWorld, camera, HERO_LENS_WIDEN, scratchPoint);
    const x = ((scratchPoint.x - anchor.rest.x) / 100) * side;
    const y = ((scratchPoint.y - anchor.rest.y) / 100) * side;
    const previousX = state.offsets[index * 2];
    const previousY = state.offsets[index * 2 + 1];
    if (Math.abs(x - previousX) < CALLOUT_EPSILON && Math.abs(y - previousY) < CALLOUT_EPSILON) return;
    state.offsets[index * 2] = x;
    state.offsets[index * 2 + 1] = y;
    layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
  });
}

interface HeroRigProps {
  root: RefObject<Group | null>;
  preset: ViewPreset;
  rigYawRef: RigYawSource;
  radius: number | null;
  inputRef: RefObject<HeroMotionInput>;
  isMotionEnabled: boolean;
  callouts: readonly CalloutPoint[];
  calloutLayers: RefObject<Array<HTMLElement | null>>;
  onReady: () => void;
  /** Where the rig leaves the cups' explode amount; the model reads it in the same frame. */
  explodeRef: RefObject<number>;
}

function HeroRig({ root, preset, rigYawRef, radius, inputRef, isMotionEnabled, callouts, calloutLayers, onReady, explodeRef }: HeroRigProps) {
  const camera = useThree((state) => state.camera);
  const width = useThree((state) => state.size.width);
  const invalidate = useThree((state) => state.invalidate);
  const rigState = useRef<RigState | null>(null);
  // The refresh skipped before the next frame of slow motion.
  const skippedRefresh = useRef(0);
  // The pose the goal is built from: the live input, with the exit held at rest until motion is on.
  const effectiveInput = useRef<HeroMotionInput>(createHeroMotionInput());

  useEffect(() => invalidate(), [isMotionEnabled, invalidate]);
  useEffect(() => () => cancelAnimationFrame(skippedRefresh.current), []);

  // Callouts return to their drawn place when the live view goes away.
  useEffect(() => {
    const layers = calloutLayers.current;
    return () =>
      layers.forEach((layer) => {
        layer?.style.removeProperty("transform");
        layer?.style.removeProperty("opacity");
      });
  }, [calloutLayers]);

  useFrame((_, rawDelta) => {
    const object = root.current;
    cancelAnimationFrame(skippedRefresh.current);
    if (!object || radius === null || !(camera instanceof PerspectiveCamera)) {
      invalidate();
      return;
    }
    const delta = Math.min(rawDelta, MAX_FRAME_DELTA);
    let state = rigState.current;
    let isMeasuring = false;
    if (!state) {
      state = createRigState(object, preset, radius, callouts.length);
      rigState.current = state;
      state.rig.apply(camera, radius);
      state.previousPosition.copy(camera.position);
      isMeasuring = true;
    } else if (state.anchors.length < callouts.length) {
      // The model rests (no motion before ready), so its anchors are taken from the still's camera.
      state.anchors.push(...anchorCallouts(object, state.fit, [callouts[state.anchors.length]]));
      isMeasuring = true;
    }

    const amountGoal = isMotionEnabled ? 1 : 0;
    stepSpring(state.amount, amountGoal, isMotionEnabled ? HERO_MOTION.rampTime : SETTLE_TIME, delta);
    if (!isMotionEnabled && state.amount.value < MOTION_FLOOR) state.amount.value = state.amount.velocity = 0;
    const amount = MathUtils.clamp(state.amount.value, 0, 1);
    if (amount > 0) state.driftTime += delta;

    const source = inputRef.current;
    const effective = effectiveInput.current;
    effective.pointerX = source.pointerX;
    effective.pointerY = source.pointerY;
    effective.exit = isMotionEnabled ? source.exit : 0;

    heroGoal(state.rest, effective, state.driftTime, amount, state.goal);
    state.rig.setGoal(state.goal);
    const isTurning = state.rig.step(delta, HERO_MOTION.followTime);
    state.rig.apply(camera, state.radius);
    rigYawRef.current = state.rig.azimuth;

    const explodeGoal = exitExplode(effective.exit);
    stepSpring(state.explode, explodeGoal, EXPLODE_FOLLOW_TIME, delta);
    const isOpening = Math.abs(state.explode.value - explodeGoal) > SETTLED || Math.abs(state.explode.velocity) > SETTLED;
    // Written before the model's parts read it (they run later in the same frame), never rendered.
    explodeRef.current = isOpening ? MathUtils.clamp(state.explode.value, 0, 1) : explodeGoal;

    if (state.anchors.length === callouts.length) trackCallouts(state, camera, width, calloutOpacity(effective.exit), calloutLayers.current);

    if (!isMeasuring && state.restFrames < READY_FRAMES) {
      state.restFrames += 1;
      if (state.restFrames === READY_FRAMES) onReady();
    }
    const speed = state.previousPosition.distanceTo(camera.position) / (Math.max(delta, 1e-3) * state.rest.distance);
    state.previousPosition.copy(camera.position);
    const isSettling = isMeasuring || state.restFrames < READY_FRAMES;
    if (isSettling || isOpening || speed > QUICK_SPEED) invalidate();
    else if (amount > 0 || isTurning) skippedRefresh.current = requestAnimationFrame(() => invalidate());
  }, RIG_PRIORITY);

  return null;
}

export interface HeroSceneProps {
  descriptor: ModelDescriptor;
  colorKey: string;
  dimensions: string | null;
  quality: StageQuality;
  /** Drift, pointer and scroll motion (after the cross-fade, unless paused). */
  isMotionEnabled: boolean;
  /** The still's square on the page: pointer and scroll are measured against it. */
  figure: RefObject<HTMLElement | null>;
  /** Callout dots of the still, in the order of `calloutLayers`. */
  callouts: readonly CalloutPoint[];
  /** One full-size layer per callout, moved with its anchor. */
  calloutLayers: RefObject<Array<HTMLElement | null>>;
  /** The resting pose has been drawn and settled: the canvas may be shown. */
  onReady: () => void;
}

export function HeroScene({ descriptor, colorKey, dimensions, quality, isMotionEnabled, figure, callouts, calloutLayers, onReady }: HeroSceneProps) {
  const root = useRef<Group>(null);
  const rigYawRef = useRef(0);
  const inputRef = useRef<HeroMotionInput>(createHeroMotionInput());
  const radius = useModelRadius(root, "hero");
  // The exit's explode amount, written by the rig every frame and read by the model's parts.
  const explodeRef = useRef(0);
  const family = descriptor.kind === "procedural" ? descriptor.family : null;
  const preset = useMemo(() => resolveViewPreset("hero", family ? FAMILY_VIEW_PRESETS[family] : undefined), [family]);

  useHeroInput(figure, inputRef, isMotionEnabled);

  return (
    <StudioStage
      rigYaw={rigYawRef}
      radius={radius ?? INITIAL_RADIUS}
      shadowResolution={quality.shadowResolution}
      keyShadowMapSize={quality.keyShadowMapSize}
    >
      <group ref={root}>
        <ProductModel descriptor={descriptor} colorKey={colorKey} dimensions={dimensions} explodeRef={explodeRef} />
      </group>
      <HeroRig
        root={root}
        preset={preset}
        rigYawRef={rigYawRef}
        radius={radius}
        inputRef={inputRef}
        isMotionEnabled={isMotionEnabled}
        callouts={callouts}
        calloutLayers={calloutLayers}
        onReady={onReady}
        explodeRef={explodeRef}
      />
    </StudioStage>
  );
}
