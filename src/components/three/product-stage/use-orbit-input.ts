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
 * - Keyboard (stage focused): arrows turn and tilt in steps, Home returns to the view.
 * A release with speed keeps turning and slows down (inertia).
 */
export interface OrbitInput {
  /** Turn away from the framed view, radians. */
  azimuth: number;
  /** Tilt away from the framed view, radians (the camera clamps it to its limits). */
  elevation: number;
  /** Turning speed after a release, radians per second. */
  velocity: number;
  isDragging: boolean;
  hasInteracted: boolean;
  /** Tilt limits relative to the framed view, written by the camera every frame. */
  elevationRange: [number, number];
}

export function createOrbitInput(): OrbitInput {
  return { azimuth: 0, elevation: 0, velocity: 0, isDragging: false, hasInteracted: false, elevationRange: [0, 0] };
}

const DEG = Math.PI / 180;
/** A drag across the full stage width turns the product this far. */
const DRAG_TURN = 200 * DEG;
const DRAG_TILT = 70 * DEG;
/** The viewer never turns further than this from the framed view (no endless spinning). */
export const MAX_TURN = 150 * DEG;
const KEY_TURN = 15 * DEG;
const KEY_TILT = 6 * DEG;
/** Weight of the newest pointer sample in the release velocity. */
const VELOCITY_SMOOTHING = 0.35;
const MIN_FLING_VELOCITY = 0.4;
const MAX_FLING_VELOCITY = 6;

interface DragState {
  pointerId: number;
  x: number;
  y: number;
  time: number;
}

function clampTurn(input: OrbitInput) {
  input.azimuth = MathUtils.clamp(input.azimuth, -MAX_TURN, MAX_TURN);
  input.elevation = MathUtils.clamp(input.elevation, input.elevationRange[0], input.elevationRange[1]);
}

function handleKey(input: OrbitInput, key: string): boolean {
  if (key === "ArrowLeft") input.azimuth += KEY_TURN;
  else if (key === "ArrowRight") input.azimuth -= KEY_TURN;
  else if (key === "ArrowUp") input.elevation += KEY_TILT;
  else if (key === "ArrowDown") input.elevation -= KEY_TILT;
  else if (key === "Home") {
    input.azimuth = 0;
    input.elevation = 0;
  } else return false;
  input.velocity = 0;
  clampTurn(input);
  return true;
}

function bindPointer(element: HTMLElement, input: OrbitInput, onChange: () => void): () => void {
  let drag: DragState | null = null;

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0 || drag) return;
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    element.setPointerCapture(event.pointerId);
    input.isDragging = true;
    input.hasInteracted = true;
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
      if (event.target !== element || !handleKey(input, event.key)) return;
      event.preventDefault();
      input.hasInteracted = true;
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
