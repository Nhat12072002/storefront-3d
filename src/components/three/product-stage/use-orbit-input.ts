"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, type RefObject } from "react";
import { MathUtils } from "three";

/**
 * Pointer and keyboard input of the product viewer, written into a plain object the camera reads
 * every frame (no React state per pointer move).
 *
 * - Mouse and pen: drag turns the product (horizontal) and tilts the camera (vertical).
 * - Touch: horizontal drags turn; vertical swipes still scroll the page (`touch-action: pan-y` on
 *   the stage hands them to the browser, which cancels the drag).
 * - Keyboard (stage focused): arrows turn and tilt in steps (Shift turns an eighth of a turn),
 *   PageUp and PageDown turn a quarter, Home returns to the view and End shows its back.
 * A release with speed keeps turning and slows down (inertia).
 *
 * A viewer either stays within MAX_TURN of its framed view (no endless spinning) or turns all the
 * way round (turnLimit null, the product page). Turning all the way round comes to rest on a whole
 * eighth of a turn when it stops close to one (detents), so a turn that ends near the side or the
 * back lands exactly on it.
 */
export interface OrbitInput {
  /** Turn away from the framed view, radians. Unwrapped: a full turn adds 2π. */
  azimuth: number;
  /** Tilt away from the framed view, radians (the camera clamps it to its limits). */
  elevation: number;
  /** Turning speed after a release, radians per second. */
  velocity: number;
  isDragging: boolean;
  hasInteracted: boolean;
  /** Tilt limits relative to the framed view, written by the camera every frame. */
  elevationRange: [number, number];
  /** Furthest turn either way from the framed view, radians; null turns all the way round. */
  readonly turnLimit: number | null;
  /** Azimuth of the framed view, radians, written by the camera every frame: detents are angles of the product. */
  baseAzimuth: number;
  /**
   * Presses on the stage so far (pointer down, any key). Motion the stage plays by itself, such as
   * Turn once, stops as soon as it changes.
   */
  presses: number;
  /** A key moved the view: the camera says where it lands once it settles. A drag clears it (drags stay silent). */
  shouldAnnounce: boolean;
}

export interface OrbitInputOptions {
  /** Radians either way from the framed view; null turns all the way round. Defaults to MAX_TURN. */
  turnLimit?: number | null;
}

const DEG = Math.PI / 180;
const TURN = 2 * Math.PI;
/** A drag across the full stage width turns the product this far. */
const DRAG_TURN = 200 * DEG;
const DRAG_TILT = 70 * DEG;
/** How far a viewer with a turn limit (every viewer but the product page's) turns from its framed view. */
export const MAX_TURN = 150 * DEG;
const KEY_TURN = 15 * DEG;
/** Shift with an arrow key, and the spacing of the detents: an eighth of a turn. */
const KEY_TURN_LARGE = 45 * DEG;
/** PageUp and PageDown: a quarter turn. */
const KEY_TURN_QUARTER = 90 * DEG;
const KEY_TILT = 6 * DEG;
/** A turn that comes to rest this close to a detent settles onto it. */
const DETENT_RANGE = 5 * DEG;
/** Weight of the newest pointer sample in the release velocity. */
const VELOCITY_SMOOTHING = 0.35;
const MIN_FLING_VELOCITY = 0.4;
const MAX_FLING_VELOCITY = 6;
/** A fling loses this much speed per second (exponential decay) and stops below MIN_FLING. */
const FLING_DECAY = 3.2;
const MIN_FLING = 0.02;

export function createOrbitInput({ turnLimit = MAX_TURN }: OrbitInputOptions = {}): OrbitInput {
  return {
    azimuth: 0,
    elevation: 0,
    velocity: 0,
    isDragging: false,
    hasInteracted: false,
    elevationRange: [0, 0],
    turnLimit,
    baseAzimuth: 0,
    presses: 0,
    shouldAnnounce: false,
  };
}

/** The turn that shows the same side as `angle` and lies closest to `from` (radians): no detour round the back. */
export function nearestTurn(angle: number, from: number): number {
  return angle + TURN * Math.round((from - angle) / TURN);
}

function clampTurn(input: OrbitInput) {
  if (input.turnLimit !== null) input.azimuth = MathUtils.clamp(input.azimuth, -input.turnLimit, input.turnLimit);
  input.elevation = MathUtils.clamp(input.elevation, input.elevationRange[0], input.elevationRange[1]);
}

/**
 * Settles a turn that came to rest within DETENT_RANGE of a whole eighth of a turn (of the product,
 * not of the turn) onto it. Only viewers that turn all the way round have detents. True when it moved.
 */
export function snapToDetent(input: OrbitInput): boolean {
  if (input.turnLimit !== null) return false;
  const azimuth = input.baseAzimuth + input.azimuth;
  const offset = Math.round(azimuth / KEY_TURN_LARGE) * KEY_TURN_LARGE - azimuth;
  // The epsilon keeps a turn that rests exactly on the edge of the range (5°) inside it.
  if (offset === 0 || Math.abs(offset) > DETENT_RANGE + 1e-9) return false;
  input.azimuth += offset;
  return true;
}

/**
 * Carries a fling on after the release; true while it still turns. Under reduced motion a fling
 * stops at once. Either way the turn settles onto a detent when it comes to rest near one.
 */
export function coastTurn(input: OrbitInput, delta: number, isStatic: boolean): boolean {
  if (input.isDragging || input.velocity === 0) return false;
  if (!isStatic) {
    input.azimuth += input.velocity * delta;
    input.velocity *= Math.exp(-FLING_DECAY * delta);
  }
  const limit = input.turnLimit;
  if (limit !== null && Math.abs(input.azimuth) >= limit) {
    input.azimuth = MathUtils.clamp(input.azimuth, -limit, limit);
    input.velocity = 0;
  }
  if (isStatic || Math.abs(input.velocity) < MIN_FLING) {
    input.velocity = 0;
    snapToDetent(input);
  }
  return input.velocity !== 0;
}

/** Applies a key to the turn; false for keys the stage does not use. */
export function handleOrbitKey(input: OrbitInput, key: string, isShift = false): boolean {
  switch (key) {
    case "ArrowLeft":
      input.azimuth += isShift ? KEY_TURN_LARGE : KEY_TURN;
      break;
    case "ArrowRight":
      input.azimuth -= isShift ? KEY_TURN_LARGE : KEY_TURN;
      break;
    case "PageUp":
      input.azimuth += KEY_TURN_QUARTER;
      break;
    case "PageDown":
      input.azimuth -= KEY_TURN_QUARTER;
      break;
    case "ArrowUp":
      input.elevation += KEY_TILT;
      break;
    case "ArrowDown":
      input.elevation -= KEY_TILT;
      break;
    case "Home":
      input.azimuth = nearestTurn(0, input.azimuth);
      input.elevation = 0;
      break;
    case "End":
      input.azimuth = nearestTurn(Math.PI, input.azimuth);
      input.elevation = 0;
      break;
    default:
      return false;
  }
  input.velocity = 0;
  clampTurn(input);
  return true;
}

interface DragState {
  pointerId: number;
  x: number;
  y: number;
  time: number;
}

function bindPointer(element: HTMLElement, input: OrbitInput, onChange: () => void): () => void {
  let drag: DragState | null = null;

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0 || drag) return;
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    element.setPointerCapture(event.pointerId);
    input.isDragging = true;
    input.hasInteracted = true;
    input.shouldAnnounce = false;
    input.presses += 1;
    input.velocity = 0;
    onChange();
  };
  const onMove = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { width, height } = element.getBoundingClientRect();
    const turn = (-(event.clientX - drag.x) / Math.max(width, 1)) * DRAG_TURN;
    const seconds = Math.max((event.timeStamp - drag.time) / 1000, 1e-3);
    input.azimuth += turn;
    if (event.pointerType !== "touch") input.elevation += ((event.clientY - drag.y) / Math.max(height, 1)) * DRAG_TILT;
    input.velocity = MathUtils.lerp(input.velocity, turn / seconds, VELOCITY_SMOOTHING);
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.time = event.timeStamp;
    clampTurn(input);
    onChange();
  };
  const onEnd = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const isFling = event.type === "pointerup" && Math.abs(input.velocity) > MIN_FLING_VELOCITY;
    input.velocity = isFling ? MathUtils.clamp(input.velocity, -MAX_FLING_VELOCITY, MAX_FLING_VELOCITY) : 0;
    input.isDragging = false;
    // A fling settles when its coast ends; a release without one settles here.
    if (!isFling) snapToDetent(input);
    drag = null;
    onChange();
  };

  element.addEventListener("pointerdown", onDown);
  element.addEventListener("pointermove", onMove);
  element.addEventListener("pointerup", onEnd);
  element.addEventListener("pointercancel", onEnd);
  return () => {
    element.removeEventListener("pointerdown", onDown);
    element.removeEventListener("pointermove", onMove);
    element.removeEventListener("pointerup", onEnd);
    element.removeEventListener("pointercancel", onEnd);
  };
}

/** Binds the stage element's pointer and keyboard input to `input` while `isEnabled`. */
export function useOrbitInput(container: RefObject<HTMLElement | null>, input: OrbitInput, isEnabled: boolean, onInteract: () => void) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const element = container.current;
    if (!element || !isEnabled) return;
    const onChange = () => {
      invalidate();
      if (input.hasInteracted) onInteract();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.target !== element) return;
      // Any key on the stage stops motion it plays by itself, even one it does not use.
      input.presses += 1;
      if (event.altKey || event.ctrlKey || event.metaKey || !handleOrbitKey(input, event.key, event.shiftKey)) {
        invalidate();
        return;
      }
      event.preventDefault();
      input.hasInteracted = true;
      input.shouldAnnounce = true;
      onChange();
    };
    const unbindPointer = bindPointer(element, input, onChange);
    element.addEventListener("keydown", onKey);
    return () => {
      unbindPointer();
      element.removeEventListener("keydown", onKey);
    };
  }, [container, input, isEnabled, invalidate, onInteract]);
}
