"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react";
import { MathUtils, PerspectiveCamera, Vector3, type Camera, type Object3D } from "three";

import type { ProceduralFamily } from "@/lib/three/model-descriptor";

import { FAMILY_VIEW_PRESETS } from "../models";
import { coastTurn, createOrbitInput, MAX_TURN, nearestTurn, snapToDetent, useOrbitInput, type OrbitInput } from "../product-stage/use-orbit-input";
import { fitView, resolveViewPreset, type ViewPreset } from "../stage/camera-fit";
import { createPose, lerpPose, OrbitRig, poseFromFit, type OrbitPose } from "../stage/orbit-rig";
import type { RigYawSource } from "../stage/studio-lighting";
import { MAX_FRAME_DELTA } from "../stage/use-animated-explode";
import type { FitPoints } from "../stage/use-fit-measure";
import { widenFov } from "./lens";
import { startTurnOnce, stepTurnOnce, turnOnceVelocity, type TurnOnce } from "./turn-once";
import { VIEWER_ANGLES, type LiveBaseView, type LiveViewReady, type ViewerAngle, type ViewerCommands } from "./viewer-support";

/**
 * The camera of the live product view. It starts on the still the shopper was looking at (same
 * view preset, same solved framing as the image pipeline) and turns around the product from there:
 * drag, touch and keys through useOrbitInput, a fling that slows down, one short idle swing that
 * shows the view is live, and a reset. The page also steers it (ViewerCommands): named angles,
 * the ruler and Turn once. Every move eases through an OrbitRig, and a frame is only requested
 * while something moves (the canvas renders on demand).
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
/** Camera smoothing in seconds: tight under a finger (and through Turn once), a glide after keys, flings and resets. */
const SMOOTH_DRAG = 0.08;
const SMOOTH_GLIDE = 0.3;
/** Reduced motion: the camera lands on its goal almost at once. */
const SMOOTH_STATIC = 0.02;
/** Frames drawn after the first framed one before the canvas replaces the still (environment, shadows, uploads). */
const SETTLE_FRAMES = 3;
/**
 * The only movement nobody asked for: once the canvas has faded in, the product swings a little to
 * one side and back, once, in under five seconds. Any input ends it; reduced motion and the visit's
 * pause flag skip it.
 */
const INTRO_DELAY_MS = 600;
const INTRO_SECONDS = 4.2;
const INTRO_SWING = 32 * DEG;
/** A named angle counts as held while the camera's goal is within this of it, degrees. */
const HELD_TOLERANCE = 1;

interface Framing {
  assembled: OrbitPose;
  exploded: OrbitPose;
  canExplode: boolean;
}

/** What a framing is solved for: a new object (other points, view, family or canvas size) solves it again. */
interface FramingInputs {
  points: FitPoints;
  preset: ViewPreset;
  aspect: number;
}

interface SolvedFraming extends Framing {
  inputs: FramingInputs;
  /** False while the exploded fit waits for the next frame (the assembled pose stands in for it). */
  isComplete: boolean;
}

/** A named angle as absolute degrees (azimuth around the product, elevation above the table). */
interface AngleTarget {
  azimuth: number;
  elevation: number;
}

interface FrameState {
  isFramed: boolean;
  settledFrames: number;
  /** Whole degrees the camera shows, as last reported. */
  azimuth: number;
  elevation: number;
  /** Degrees the camera turned to, as last reported to the ruler. */
  turn: number;
  /** Elevation of the framed view, radians: named angles tilt from it. */
  baseElevation: number;
  held: ViewerAngle | null;
}

type IntroPhase = "pending" | "playing" | "done";

/** Turn once while it plays, with the presses on the stage when it started (a new press ends it). */
interface TurnPlayback {
  turn: TurnOnce;
  presses: number;
}

/** True when exploding moves something (or shows parts, such as drivers, that only exist exploded). */
function separatesIntoLayers(points: FitPoints): boolean {
  const { assembled, exploded } = points;
  if (assembled.length !== exploded.length) return true;
  for (let index = 0; index < assembled.length; index += 1) {
    if (Math.abs(assembled[index] - exploded[index]) > 1e-5) return true;
  }
  return false;
}

/**
 * The framing for `inputs`, solved in the frame loop rather than while React renders. Each fit is
 * a few hundred projections of the whole sample, so while the canvas boots behind the still the
 * two take a frame each: the assembled fit first (the camera starts there), the exploded one in the
 * next hidden frame. After the boot (a resize) both are solved in the same frame. A model that does
 * not come apart has one fit: it never renders exploded, so its exploded pose is never used.
 */
function solveFraming(current: SolvedFraming | null, inputs: FramingInputs, isBooting: boolean): SolvedFraming {
  let framing = current;
  if (!framing || framing.inputs !== inputs) {
    const assembled = poseFromFit(fitView(inputs.points.assembled, inputs.preset, inputs.aspect));
    assembled.fov = widenFov(inputs.preset.fov, 1 / POSTER_SCALE);
    const canExplode = separatesIntoLayers(inputs.points);
    framing = { inputs, assembled, exploded: assembled, canExplode, isComplete: !canExplode };
    if (isBooting) return framing;
  }
  if (!framing.isComplete) {
    const exploded = poseFromFit(fitView(inputs.points.exploded, inputs.preset, inputs.aspect));
    exploded.fov = framing.assembled.fov;
    framing = { ...framing, exploded, isComplete: true };
  }
  return framing;
}

/** Back to the framed view, the short way round, saying where it lands. */
function resetTurn(input: OrbitInput) {
  input.azimuth = nearestTurn(0, input.azimuth);
  input.elevation = 0;
  input.velocity = 0;
  input.shouldAnnounce = true;
}

/**
 * Ends Turn once if it plays. `shouldCoast` (the Stop turning button) carries its speed into a short
 * coast and says where it lands; otherwise a new input takes over from wherever the turn got to.
 */
function stopTurning(playback: RefObject<TurnPlayback | null>, input: OrbitInput, shouldCoast: boolean, onTurningChange: (isTurning: boolean) => void) {
  const current = playback.current;
  if (!current) return;
  playback.current = null;
  if (shouldCoast) {
    input.velocity = turnOnceVelocity(current.turn);
    input.shouldAnnounce = true;
  }
  onTurningChange(false);
}

/**
 * Plays Turn once into the turn; true while it plays. A new press on the stage (or a drag) hands
 * the turn over to the shopper from wherever it has got to; a turn played out says where it is.
 */
function playTurnOnce(playback: RefObject<TurnPlayback | null>, input: OrbitInput, delta: number, onTurningChange: (isTurning: boolean) => void): boolean {
  const current = playback.current;
  if (!current) return false;
  if (input.presses !== current.presses || input.isDragging) {
    stopTurning(playback, input, false, onTurningChange);
    return false;
  }
  const isPlaying = stepTurnOnce(current.turn, delta);
  input.azimuth = current.turn.azimuth;
  if (!isPlaying) {
    playback.current = null;
    input.shouldAnnounce = true;
    onTurningChange(false);
  }
  return isPlaying;
}

/** The framed view as useOrbitInput measures against it: its heading (detents) and tilt limits relative to it. */
function writeBase(input: OrbitInput, base: OrbitPose) {
  input.baseAzimuth = base.azimuth;
  input.elevationRange[0] = Math.min(MIN_ELEVATION, base.elevation) - base.elevation;
  input.elevationRange[1] = Math.max(MAX_ELEVATION, base.elevation) - base.elevation;
}

/** True once, when a settle is to be said aloud. */
function takeAnnouncement(input: OrbitInput): boolean {
  if (!input.shouldAnnounce) return false;
  input.shouldAnnounce = false;
  return true;
}

/** Writes the idle swing into the turn; true while it plays. */
function swing(input: OrbitInput, elapsed: number): boolean {
  const progress = elapsed / INTRO_SECONDS;
  input.azimuth = progress >= 1 ? 0 : (INTRO_SWING * (1 - Math.cos(2 * Math.PI * progress))) / 2;
  return progress < 1;
}

function clampElevation(elevation: number, base: number): number {
  return MathUtils.clamp(elevation, Math.min(MIN_ELEVATION, base), Math.max(MAX_ELEVATION, base));
}

function composeGoal(framing: Framing, explode: number, input: OrbitInput, out: OrbitPose): OrbitPose {
  lerpPose(framing.assembled, framing.exploded, explode, out);
  out.azimuth += input.azimuth;
  out.elevation = clampElevation(out.elevation + input.elevation, out.elevation);
  return out;
}

/**
 * The named angles of a family, from the same presets as its stills: Front is the hero view,
 * Three-quarter the angle view, Side the side view; Back faces the front from behind and Top
 * looks down from the front's heading, as steeply as the camera goes.
 */
function angleTargets(family: ProceduralFamily | null): Record<ViewerAngle, AngleTarget> {
  const overrides = family ? FAMILY_VIEW_PRESETS[family] : undefined;
  const hero = resolveViewPreset("hero", overrides);
  const angle = resolveViewPreset("angle", overrides);
  const side = resolveViewPreset("side", overrides);
  return {
    front: { azimuth: hero.azimuth, elevation: hero.elevation },
    "three-quarter": { azimuth: angle.azimuth, elevation: angle.elevation },
    side: { azimuth: side.azimuth, elevation: side.elevation },
    back: { azimuth: hero.azimuth + 180, elevation: hero.elevation },
    top: { azimuth: hero.azimuth, elevation: MAX_ELEVATION / DEG },
  };
}

/** Distance between two headings in degrees, the short way round (0..180). */
function headingGap(from: number, to: number): number {
  return Math.abs(MathUtils.euclideanModulo(to - from + 180, 360) - 180);
}

/** The named angle `azimuth` and `elevation` (degrees) stand on, if any. */
function matchAngle(targets: Record<ViewerAngle, AngleTarget>, azimuth: number, elevation: number): ViewerAngle | null {
  for (let index = 0; index < VIEWER_ANGLES.length; index += 1) {
    const key = VIEWER_ANGLES[index].key;
    const target = targets[key];
    if (headingGap(azimuth, target.azimuth) <= HELD_TOLERANCE && Math.abs(elevation - target.elevation) <= HELD_TOLERANCE) return key;
  }
  return null;
}

interface CommandContext {
  input: OrbitInput;
  playback: RefObject<TurnPlayback | null>;
  intro: RefObject<{ phase: IntroPhase; elapsed: number }>;
  frame: RefObject<FrameState>;
  targets: Record<ViewerAngle, AngleTarget>;
  invalidate: () => void;
  onInteract: () => void;
  onTurningChange: (isTurning: boolean) => void;
}

/**
 * The page's ways of steering the camera. They only write the input (the frame loop does the
 * rest), so any event handler may call them. Each one ends Turn once and the idle swing first.
 */
function createCommands({ input, playback, intro, frame, targets, invalidate, onInteract, onTurningChange }: CommandContext): ViewerCommands {
  const takeOver = () => {
    stopTurning(playback, input, false, onTurningChange);
    intro.current.phase = "done";
    input.velocity = 0;
    input.hasInteracted = true;
    onInteract();
  };
  return {
    showAngle: (angle) => {
      takeOver();
      const target = targets[angle];
      input.azimuth = nearestTurn(target.azimuth * DEG - input.baseAzimuth, input.azimuth);
      input.elevation = MathUtils.clamp(target.elevation * DEG - frame.current.baseElevation, ...input.elevationRange);
      input.shouldAnnounce = true;
      invalidate();
    },
    turnTo: (azimuth, isScrubbing) => {
      takeOver();
      input.azimuth = nearestTurn(azimuth * DEG - input.baseAzimuth, input.azimuth);
      if (input.turnLimit !== null) input.azimuth = MathUtils.clamp(input.azimuth, -input.turnLimit, input.turnLimit);
      input.isDragging = isScrubbing;
      input.shouldAnnounce = false;
      if (!isScrubbing) snapToDetent(input);
      invalidate();
    },
    setTurning: (isTurning) => {
      if (!isTurning) {
        stopTurning(playback, input, true, onTurningChange);
        invalidate();
        return;
      }
      // Only a view that turns all the way round can make a whole turn.
      if (playback.current || input.turnLimit !== null) return;
      takeOver();
      playback.current = { turn: startTurnOnce(input.azimuth), presses: input.presses };
      input.shouldAnnounce = false;
      onTurningChange(true);
      invalidate();
    },
  };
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
  /** Radians either way from the framed view, or null to turn all the way round. Defaults to MAX_TURN. */
  turnLimit?: number | null;
  /** Holds the camera's commands while the view is live (null otherwise). */
  commandsRef: RefObject<ViewerCommands | null>;
  onAngles: (azimuth: number, elevation: number) => void;
  /** Every frame the camera turns: its azimuth in degrees, unwrapped (a full turn adds 360). */
  onTurn: (azimuth: number) => void;
  /** The named angle the camera rests on (or is gliding to), whenever that changes. */
  onHeldAngle: (angle: ViewerAngle | null) => void;
  /** A key, a named angle, a reset or Turn once came to rest, in whole degrees. Drags stay silent. */
  onSettle: (azimuth: number, elevation: number) => void;
  /** Turn once started (true) or ended, played out or stopped. */
  onTurningChange: (isTurning: boolean) => void;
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
  turnLimit = MAX_TURN,
  commandsRef,
  onAngles,
  onTurn,
  onHeldAngle,
  onSettle,
  onTurningChange,
  onInteract,
  onIntroDone,
}: ViewerCameraOptions): LiveViewReady | null {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const [input] = useState(() => createOrbitInput({ turnLimit }));
  const [ready, setReady] = useState<LiveViewReady | null>(null);
  const rig = useRef<OrbitRig | null>(null);
  const goal = useRef<OrbitPose | null>(null);
  const frame = useRef<FrameState>({
    isFramed: false,
    settledFrames: 0,
    azimuth: Number.NaN,
    elevation: Number.NaN,
    turn: Number.NaN,
    baseElevation: 0,
    held: null,
  });
  const intro = useRef<{ phase: IntroPhase; elapsed: number }>({ phase: "pending", elapsed: 0 });
  const playback = useRef<TurnPlayback | null>(null);
  const seenReset = useRef(resetCount);
  const isReady = ready !== null;
  const targets = useMemo(() => angleTargets(family), [family]);

  const framingInputs = useMemo<FramingInputs | null>(() => {
    if (!points) return null;
    const preset = resolveViewPreset(baseView, family ? FAMILY_VIEW_PRESETS[family] : undefined);
    return { points, preset, aspect: width / Math.max(height, 1) };
  }, [points, baseView, family, width, height]);
  const solvedFraming = useRef<SolvedFraming | null>(null);

  useOrbitInput(container, input, isReady, onInteract);

  useEffect(() => {
    if (seenReset.current === resetCount) return;
    seenReset.current = resetCount;
    stopTurning(playback, input, false, onTurningChange);
    resetTurn(input);
    intro.current.phase = "done";
    invalidate();
  }, [resetCount, input, invalidate, onTurningChange]);

  useEffect(() => {
    if (!isReady) return;
    commandsRef.current = createCommands({ input, playback, intro, frame, targets, invalidate, onInteract, onTurningChange });
    return () => {
      commandsRef.current = null;
    };
  }, [isReady, commandsRef, input, targets, invalidate, onInteract, onTurningChange]);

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
    if (!framingInputs || !object || !(camera instanceof PerspectiveCamera)) return;
    const state = frame.current;
    const framing = solveFraming(solvedFraming.current, framingInputs, state.settledFrames < SETTLE_FRAMES);
    solvedFraming.current = framing;

    const delta = Math.min(frameDelta, MAX_FRAME_DELTA);
    writeBase(input, framing.assembled);
    state.baseElevation = framing.assembled.elevation;
    let isBusy = coastTurn(input, delta, isStatic);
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
    isBusy = playTurnOnce(playback, input, delta, onTurningChange) || isBusy;

    const cameraRig = (rig.current ??= new OrbitRig());
    const target = composeGoal(framing, explode, input, (goal.current ??= createPose()));
    if (state.isFramed) cameraRig.setGoal(target);
    else {
      cameraRig.snap(target);
      state.isFramed = true;
    }
    const isFollowing = input.isDragging || playback.current !== null;
    const smoothTime = isStatic ? SMOOTH_STATIC : isFollowing ? SMOOTH_DRAG : SMOOTH_GLIDE;
    const isMoving = cameraRig.step(delta, smoothTime);
    cameraRig.apply(camera, points?.radius ?? 0.15);
    rigYawRef.current = cameraRig.azimuth;

    const turn = cameraRig.azimuth / DEG;
    if (turn !== state.turn) {
      state.turn = turn;
      onTurn(turn);
    }
    const [azimuth, elevation] = readAngles(camera);
    if (azimuth !== state.azimuth || elevation !== state.elevation) {
      state.azimuth = azimuth;
      state.elevation = elevation;
      onAngles(azimuth, elevation);
    }

    // A named angle is held while the goal rests on it: pressed as soon as it is chosen, released
    // as soon as a drag, a fling or Turn once moves away (never lit in passing).
    const isAtRest = !isBusy && !input.isDragging && introState.phase !== "playing";
    const held = isAtRest ? matchAngle(targets, target.azimuth / DEG, target.elevation / DEG) : null;
    if (held !== state.held) {
      state.held = held;
      onHeldAngle(held);
    }
    // Said once the readout reaches the goal's whole degrees, not when the last spring decimal settles.
    if (input.shouldAnnounce && isAtRest) {
      const goalAzimuth = Math.round(MathUtils.euclideanModulo(target.azimuth / DEG, 360)) % 360;
      const hasArrived = azimuth === goalAzimuth && elevation === Math.round(target.elevation / DEG);
      if ((!isMoving || hasArrived) && takeAnnouncement(input)) onSettle(azimuth, elevation);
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
