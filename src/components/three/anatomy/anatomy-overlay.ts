import { Vector3, type Camera, type Object3D } from "three";

import { anchorParts, anchorWorldPosition, localBounds, projectToFrame, type PartAnchor } from "../stage/part-anchors";
import { areDotsShown, type AnatomyOverlay } from "./anatomy-channel";

/**
 * Writes the drawing's page elements from the live scene, in the frame they are drawn with: each
 * dot on its part, the centre line through the right cup's layers, and the explode instrument.
 * Positions are written only when they moved by a visible amount, so a still frame writes nothing.
 */

/** The cup whose layers come apart toward the viewer, and the ends of its stack. */
const AXIS_START_PART = "cushion-right";
const AXIS_END_PART = "cap-right";
/** The centre line runs past the stack at both ends by this share of the cup's height. */
const AXIS_OVERRUN = 0.45;
/** Smallest move written to the page, CSS pixels. */
const PIXEL_EPSILON = 0.05;
/** The centre line fades in over this part of the explode. */
const AXIS_FADE_FROM = 0.04;
const AXIS_FADE_TO = 0.3;

interface AxisAnchor {
  object: Object3D;
  local: Vector3;
}

export interface OverlayTracker {
  anchors: PartAnchor[];
  axis: [AxisAnchor, AxisAnchor] | null;
  /** Last dot positions written (x, y per anchor), so unchanged frames write nothing. */
  written: Float32Array;
  axisWritten: Float32Array;
  readout: number;
  explode: number;
  areDotsShown: boolean;
}

/** Centre of the box face of `object` at the low (−1) or high (+1) end of its local z, pushed out. */
function axisAnchor(object: Object3D, end: -1 | 1, overrun: number): AxisAnchor {
  const box = localBounds(object);
  const local = box.getCenter(new Vector3());
  local.z = (end < 0 ? box.min.z : box.max.z) + end * overrun;
  return { object, local };
}

/** Anchors for the named parts and the cup's centre line, taken once the model is measured. */
export function createOverlayTracker(root: Object3D, parts: readonly string[]): OverlayTracker {
  const start = root.getObjectByName(AXIS_START_PART);
  const end = root.getObjectByName(AXIS_END_PART);
  let axis: OverlayTracker["axis"] = null;
  if (start && end) {
    const height = localBounds(start).getSize(new Vector3()).y;
    axis = [axisAnchor(start, -1, height * AXIS_OVERRUN * 0.4), axisAnchor(end, 1, height * AXIS_OVERRUN)];
  }
  const anchors = anchorParts(root, parts);
  return {
    anchors,
    axis,
    written: new Float32Array(anchors.length * 2).fill(Number.NaN),
    axisWritten: new Float32Array([Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN]),
    readout: -1,
    explode: Number.NaN,
    areDotsShown: false,
  };
}

const world = new Vector3();
const point = { x: 0, y: 0 };

function smoothstep(value: number, from: number, to: number): number {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * One frame of the overlay: `camera` as drawn (matrices current), the canvas `width` × `height`
 * in CSS pixels, and the explode amount the parts were placed at.
 */
export function trackOverlay(tracker: OverlayTracker, overlay: AnatomyOverlay, camera: Camera, width: number, height: number, explode: number): void {
  camera.updateMatrixWorld();
  const written = tracker.written;
  tracker.anchors.forEach((anchor, index) => {
    const dot = overlay.dots.get(anchor.part);
    if (!dot) return;
    const isInFront = projectToFrame(anchorWorldPosition(anchor, world), camera, width, height, point);
    if (Math.abs(written[index * 2] - point.x) < PIXEL_EPSILON && Math.abs(written[index * 2 + 1] - point.y) < PIXEL_EPSILON) return;
    written[index * 2] = point.x;
    written[index * 2 + 1] = point.y;
    dot.style.transform = `translate3d(${point.x.toFixed(2)}px, ${point.y.toFixed(2)}px, 0)`;
    dot.style.visibility = isInFront ? "" : "hidden";
  });

  const shown = areDotsShown(explode, tracker.areDotsShown);
  if (shown !== tracker.areDotsShown && overlay.layer) {
    tracker.areDotsShown = shown;
    overlay.layer.toggleAttribute("data-shown", shown);
  }

  const line = overlay.axis;
  if (line && tracker.axis) {
    const [start, end] = tracker.axis;
    projectToFrame(anchorWorldPosition(start, world), camera, width, height, point);
    const x1 = point.x;
    const y1 = point.y;
    projectToFrame(anchorWorldPosition(end, world), camera, width, height, point);
    const opacity = smoothstep(explode, AXIS_FADE_FROM, AXIS_FADE_TO);
    const last = tracker.axisWritten;
    const isMoved =
      !(Math.abs(last[0] - x1) < PIXEL_EPSILON && Math.abs(last[1] - y1) < PIXEL_EPSILON) ||
      !(Math.abs(last[2] - point.x) < PIXEL_EPSILON && Math.abs(last[3] - point.y) < PIXEL_EPSILON) ||
      !(Math.abs(last[4] - opacity) < 1e-3);
    if (isMoved) {
      last[0] = x1;
      last[1] = y1;
      last[2] = point.x;
      last[3] = point.y;
      last[4] = opacity;
      line.setAttribute("x1", x1.toFixed(2));
      line.setAttribute("y1", y1.toFixed(2));
      line.setAttribute("x2", point.x.toFixed(2));
      line.setAttribute("y2", point.y.toFixed(2));
      line.style.opacity = opacity.toFixed(3);
    }
  }

  if (explode !== tracker.explode) {
    tracker.explode = explode;
    const percent = Math.round(explode * 100);
    if (overlay.readout && percent !== tracker.readout) {
      tracker.readout = percent;
      overlay.readout.textContent = String(percent).padStart(3, "0");
    }
    if (overlay.thumb) overlay.thumb.style.left = `${(explode * 100).toFixed(2)}%`;
    if (overlay.fill) overlay.fill.style.transform = `scaleX(${explode.toFixed(4)})`;
  }
}
