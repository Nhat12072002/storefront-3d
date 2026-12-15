"use client";

import { useCallback, useState, useSyncExternalStore, type RefObject } from "react";

import { useReducedMotion } from "@/hooks/use-reduced-motion";

import { deviceStillReason, type StillReason } from "./capabilities";
import { useCanvasSlot } from "./use-canvas-slot";
import { useStageVisibility } from "./use-stage-visibility";

export type StageFailure = Extract<StillReason, "context-lost" | "load-error">;

export interface LiveStageOptions {
  /** False when there is nothing to draw (no descriptor): the still is all there is. */
  hasModel: boolean;
  /** Changing it (another product, another colour set) clears an earlier failure and tries again. */
  resetKey: string;
}

export interface LiveStage {
  /** Mount the canvas. */
  isLive: boolean;
  /** Render frames (the stage is on screen); a mounted canvas offscreen is paused. */
  isVisible: boolean;
  /** Why the still is showing, or null while live. */
  reason: StillReason | null;
  /** Called by the canvas when the context is lost or the model fails: back to the still for good. */
  reportFailure: (failure: StageFailure) => void;
}

// The device answer never changes during a visit: nothing to subscribe to.
const subscribeNever = () => () => undefined;
const pendingOnServer = (): StillReason | null => "pending";

/**
 * Decides whether a 3D stage shows its live canvas or its rendered still. Live needs, in order: a
 * model, a capable device (hardware WebGL 2, no Save-Data, not low-power), no reduced-motion
 * preference, no earlier failure, the stage near the viewport and one of the two canvas slots.
 */
export function useLiveStage(ref: RefObject<Element | null>, { hasModel, resetKey }: LiveStageOptions): LiveStage {
  const deviceReason = useSyncExternalStore(subscribeNever, deviceStillReason, pendingOnServer);
  const isReducedMotion = useReducedMotion();
  const { isNear, isVisible } = useStageVisibility(ref);
  const [failure, setFailure] = useState<{ key: string; reason: StageFailure } | null>(null);
  const activeFailure = failure?.key === resetKey ? failure.reason : null;

  const wantsSlot = hasModel && deviceReason === null && !isReducedMotion && activeFailure === null && isNear;
  // Off screen, the slot is held on credit: a stage the shopper can see may take it (canvas-registry).
  const hasSlot = useCanvasSlot(wantsSlot, isVisible);

  const reportFailure = useCallback((reason: StageFailure) => setFailure({ key: resetKey, reason }), [resetKey]);

  return { isLive: hasSlot, isVisible, reason: stillReason(), reportFailure };

  function stillReason(): StillReason | null {
    if (!hasModel) return "no-model";
    if (deviceReason !== null) return deviceReason;
    if (isReducedMotion) return "reduced-motion";
    if (activeFailure !== null) return activeFailure;
    if (!isNear) return "far";
    return hasSlot ? null : "waiting";
  }
}
