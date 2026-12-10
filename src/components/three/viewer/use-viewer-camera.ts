"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react";
import { MathUtils, PerspectiveCamera, Vector3, type Camera, type Object3D } from "three";

import type { ProceduralFamily } from "@/lib/three/model-descriptor";

import { FAMILY_VIEW_PRESETS } from "../models";
import { createOrbitInput, MAX_TURN, useOrbitInput, type OrbitInput } from "../product-stage/use-orbit-input";
import { fitView, resolveViewPreset } from "../stage/camera-fit";
import { createPose, lerpPose, OrbitRig, poseFromFit, type OrbitPose } from "../stage/orbit-rig";
import type { RigYawSource } from "../stage/studio-lighting";
import { MAX_FRAME_DELTA } from "../stage/use-animated-explode";
import type { FitPoints } from "../stage/use-fit-measure";
import { widenFov } from "./lens";
import type { LiveBaseView, LiveViewReady } from "./viewer-support";

/**
 * The camera of the live product view. It starts on the still the shopper was looking at (same
 * view preset, same solved framing as the image pipeline) and turns around the product from there:
 * drag, touch and arrow keys through useOrbitInput, a fling that slows down, one short idle swing
 * that shows the view is live, and a reset. Every move eases through an OrbitRig, and a frame is
 * only requested while something moves (the canvas renders on demand).
 */

const DEG = Math.PI / 180;

/**
 * The stills stand on the stage with 5% padding all round (product-gallery.tsx), the canvas fills
 * the stage. Widening the lens by that ratio from the same camera position makes the first live
 * frame land on the still it replaces.
 */
const POSTER_SCALE = 0.9;
/** Absolute tilt limits: never under the table, never straight down on the product. */
const MIN_ELEVATION = 1 * DEG;
const MAX_ELEVATION = 55 * DEG;
/** Camera smoothing in seconds: tight under a finger, a glide after keys, flings and resets. */
const SMOOTH_DRAG = 0.08;
const SMOOTH_GLIDE = 0.3;
/** Reduced motion: the camera lands on its goal almost at once. */
const SMOOTH_STATIC = 0.02;
/** A fling loses this much speed per second (exponential decay) and stops below MIN_FLING. */
const FLING_DECAY = 3.2;
const MIN_FLING = 0.02;
/** Frames drawn after the first framed one before the canvas replaces the still (environment, shadows, uploads). */
const SETTLE_FRAMES = 3;
/**
 * The only movement nobody asked for: once the canvas has faded in, the product swings a little to
 * one side and back, once, in under five seconds. Any input ends it; reduced motion skips it.
 */
const INTRO_DELAY_MS = 600;
const INTRO_SECONDS = 4.2;
const INTRO_SWING = 32 * DEG;

interface Framing {
  assembled: OrbitPose;
  exploded: OrbitPose;
  canExplode: boolean;
}

interface FrameState {
  isFramed: boolean;
  settledFrames: number;
  azimuth: number;
  elevation: number;
}

type IntroPhase = "pending" | "playing" | "done";

/** True when exploding moves something (or shows parts, such as drivers, that only exist exploded). */
function separatesIntoLayers(points: FitPoints): boolean {
  const { assembled, exploded } = points;
  if (assembled.length !== exploded.length) return true;
  for (let index = 0; index < assembled.length; index += 1) {
    if (Math.abs(assembled[index] - exploded[index]) > 1e-5) return true;
  }
  return false;
}

function resetTurn(input: OrbitInput) {
  input.azimuth = 0;
  input.elevation = 0;
  input.velocity = 0;
}

/** Tilt limits relative to the framed view, as useOrbitInput clamps them. */
function writeTiltRange(input: OrbitInput, baseElevation: number) {
  input.elevationRange[0] = Math.min(MIN_ELEVATION, baseElevation) - baseElevation;
  input.elevationRange[1] = Math.max(MAX_ELEVATION, baseElevation) - baseElevation;
}

/** Carries a fling on after the release; true while it still turns. */
function coast(input: OrbitInput, delta: number, isStatic: boolean): boolean {
  if (input.isDragging || input.velocity === 0) return false;
  if (isStatic) {
    input.velocity = 0;
    return false;
  }
  input.azimuth = MathUtils.clamp(input.azimuth + input.velocity * delta, -MAX_TURN, MAX_TURN);
  input.velocity *= Math.exp(-FLING_DECAY * delta);
  if (Math.abs(input.velocity) < MIN_FLING || Math.abs(input.azimuth) >= MAX_TURN) input.velocity = 0;
  return input.velocity !== 0;
}

/** Writes the idle swing into the turn; true while it plays. */
function swing(input: OrbitInput, elapsed: number): boolean {
  const progress = elapsed / INTRO_SECONDS;
  input.azimuth = progress >= 1 ? 0 : (INTRO_SWING * (1 - Math.cos(2 * Math.PI * progress))) / 2;
  return progress < 1;
}

function composeGoal(framing: Framing, explode: number, input: OrbitInput, out: OrbitPose): OrbitPose {
  lerpPose(framing.assembled, framing.exploded, explode, out);
  out.azimuth += input.azimuth;
  out.elevation = MathUtils.clamp(out.elevation + input.elevation, Math.min(MIN_ELEVATION, out.elevation), Math.max(MAX_ELEVATION, out.elevation));
  return out;
}

const lookDirection = new Vector3();

/** Whole degrees the camera looks from: azimuth 0-359 around the product, elevation above the table. */
function readAngles(camera: Camera): [number, number] {
  camera.getWorldDirection(lookDirection);
  const azimuth = Math.round(MathUtils.euclideanModulo(Math.atan2(-lookDirection.x, -lookDirection.z) / DEG, 360)) % 360;
  const elevation = Math.round(Math.asin(MathUtils.clamp(-lookDirection.y, -1, 1)) / DEG);
  return [azimuth, elevation];
}

export interface ViewerCameraOptions {
  /** Group around the model. */
  root: RefObject<Object3D | null>;
  /** Fit points of the model, assembled and exploded (null while measuring). */
  points: FitPoints | null;
  /** Explode amount the model renders with. */
  explode: number;
  family: ProceduralFamily | null;
  baseView: LiveBaseView;
  /** Element that takes pointer and key input (the stage surface outside the canvas). */
  container: RefObject<HTMLElement | null>;
  /** Lighting rig turned with the camera, so the product is lit as it is in its stills. */
  rigYawRef: RigYawSource;
  /** Changing it sends the camera back to the framed view. */
  resetCount: number;
  /** Reduced motion (or an automated browser): no idle swing, no fling, near-instant moves. */
  isStatic: boolean;
  playIntro: boolean;
  onAngles: (azimuth: number, elevation: number) => void;
  onInteract: () => void;
  onIntroDone: () => void;
}

/** Drives the camera; returns what the view can do once its first frame is on screen, else null. */
export function useViewerCamera({
  root,
  points,
  explode,
  family,
  baseView,
  container,
  rigYawRef,
  resetCount,
  isStatic,
  playIntro,
  onAngles,
  onInteract,
  onIntroDone,
}: ViewerCameraOptions): LiveViewReady | null {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const [input] = useState(createOrbitInput);
  const [ready, setReady] = useState<LiveViewReady | null>(null);
  const rig = useRef<OrbitRig | null>(null);
  const goal = useRef<OrbitPose | null>(null);
  const frame = useRef<FrameState>({ isFramed: false, settledFrames: 0, azimuth: Number.NaN, elevation: Number.NaN });
  const intro = useRef<{ phase: IntroPhase; elapsed: number }>({ phase: "pending", elapsed: 0 });
  const seenReset = useRef(resetCount);
  const isReady = ready !== null;

  const framing = useMemo<Framing | null>(() => {
    if (!points) return null;
    const preset = resolveViewPreset(baseView, family ? FAMILY_VIEW_PRESETS[family] : undefined);
    const aspect = width / Math.max(height, 1);
    const assembled = poseFromFit(fitView(points.assembled, preset, aspect));
    const exploded = poseFromFit(fitView(points.exploded, preset, aspect));
    assembled.fov = widenFov(preset.fov, 1 / POSTER_SCALE);
    exploded.fov = assembled.fov;
    return { assembled, exploded, canExplode: separatesIntoLayers(points) };
  }, [points, baseView, family, width, height]);

  useOrbitInput(container, input, isReady, onInteract);

  useEffect(() => {
    if (seenReset.current === resetCount) return;
    seenReset.current = resetCount;
    resetTurn(input);
    intro.current.phase = "done";
    invalidate();
  }, [resetCount, input, invalidate]);

  const beginIntro = useEffectEvent((): (() => void) | undefined => {
    const state = intro.current;
    if (state.phase !== "pending") return undefined;
    if (!playIntro || isStatic || input.hasInteracted) {
      state.phase = "done";
      onIntroDone();
      return undefined;
    }
    const timer = window.setTimeout(() => {
      if (state.phase !== "pending") return;
      state.phase = "playing";
      invalidate();
    }, INTRO_DELAY_MS);
    return () => window.clearTimeout(timer);
  });

  useEffect(() => {
    if (isReady) return beginIntro();
  }, [isReady]);

  useFrame((_, frameDelta) => {
    const object = root.current;
    if (!framing || !object || !(camera instanceof PerspectiveCamera)) return;
    const state = frame.current;

    const delta = Math.min(frameDelta, MAX_FRAME_DELTA);
    writeTiltRange(input, framing.assembled.elevation);
    let isBusy = coast(input, delta, isStatic);
    const introState = intro.current;
    if (introState.phase === "playing") {
      if (input.hasInteracted || isStatic) {
        introState.phase = "done";
        onIntroDone();
      } else {
        introState.elapsed += delta;
        isBusy = swing(input, introState.elapsed) || isBusy;
        if (!isBusy) {
          introState.phase = "done";
          onIntroDone();
        }
      }
    }

    const cameraRig = (rig.current ??= new OrbitRig());
    const target = composeGoal(framing, explode, input, (goal.current ??= createPose()));
    if (state.isFramed) cameraRig.setGoal(target);
    else {
      cameraRig.snap(target);
      state.isFramed = true;
    }
    const smoothTime = isStatic ? SMOOTH_STATIC : input.isDragging ? SMOOTH_DRAG : SMOOTH_GLIDE;
    const isMoving = cameraRig.step(delta, smoothTime);
    cameraRig.apply(camera, points?.radius ?? 0.15);
    rigYawRef.current = cameraRig.azimuth;

    const [azimuth, elevation] = readAngles(camera);
    if (azimuth !== state.azimuth || elevation !== state.elevation) {
      state.azimuth = azimuth;
      state.elevation = elevation;
      onAngles(azimuth, elevation);
    }

    if (state.settledFrames < SETTLE_FRAMES) {
      state.settledFrames += 1;
      if (state.settledFrames === SETTLE_FRAMES) setReady({ canExplode: framing.canExplode });
      invalidate();
      return;
    }
    if (isMoving || isBusy) invalidate();
  });

  return ready;
}
