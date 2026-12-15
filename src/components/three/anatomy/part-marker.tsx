"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import { Vector3, type Camera, type Object3D } from "three";

import { anchorParts, anchorWorldPosition, projectToFrame, type PartAnchor } from "../stage/part-anchors";

/**
 * Pins the page's numbered dot to one part of a live model, as Anatomy pins its balloons: a point
 * of the part's own box (part-anchors), carried with the part as the camera turns and the model
 * comes apart. The dot is a page element over the canvas, moved by a direct style write in the
 * frames the stage draws anyway, and marked `data-shown` while the part is in front of the camera.
 *
 * Mount it only while a part is marked: mounted after the camera's frame callback, it runs after
 * it in the same frame, so the dot never trails the turn by a frame.
 */

export interface PartMarkerProps {
  /** Group around the model. */
  root: RefObject<Object3D | null>;
  /** The marked part (PartEntry.part). */
  part: string;
  /** The dot, positioned at the canvas's top left corner. */
  dot: RefObject<HTMLElement | null>;
}

/** Smallest move written to the page, CSS pixels. */
const EPSILON = 0.05;

const world = new Vector3();
const point = { x: 0, y: 0 };

interface MarkerState {
  anchor: PartAnchor | null;
  /** The offset last written to the dot. */
  x: number;
  y: number;
}

function isInside(object: Object3D, root: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) if (node === root) return true;
  return false;
}

/** Moves the dot onto the part's anchor and shows it while the part is in front of the camera. */
function placeDot(element: HTMLElement, state: MarkerState, model: Object3D, part: string, camera: Camera, width: number, height: number): void {
  // A model built again (another size) leaves the old part behind: anchor the new one.
  if (state.anchor && !isInside(state.anchor.object, model)) state.anchor = null;
  state.anchor ??= anchorParts(model, [part])[0] ?? null;
  const isInFront = state.anchor !== null && projectToFrame(anchorWorldPosition(state.anchor, world), camera, width, height, point);
  element.toggleAttribute("data-shown", isInFront);
  if (!isInFront || (Math.abs(point.x - state.x) < EPSILON && Math.abs(point.y - state.y) < EPSILON)) return;
  state.x = point.x;
  state.y = point.y;
  element.style.transform = `translate3d(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px, 0)`;
}

export function PartMarker({ root, part, dot }: PartMarkerProps) {
  const camera = useThree((state) => state.camera);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const invalidate = useThree((state) => state.invalidate);
  const marker = useRef<MarkerState>({ anchor: null, x: Number.NaN, y: Number.NaN });

  useEffect(() => {
    marker.current = { anchor: null, x: Number.NaN, y: Number.NaN };
    invalidate();
  }, [part, invalidate]);

  useEffect(() => {
    const element = dot.current;
    return () => element?.removeAttribute("data-shown");
  }, [dot]);

  useFrame(() => {
    const element = dot.current;
    const model = root.current;
    if (element && model) placeDot(element, marker.current, model, part, camera, width, height);
  });

  return null;
}
