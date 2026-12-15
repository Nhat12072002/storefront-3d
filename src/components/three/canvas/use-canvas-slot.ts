"use client";

import { useEffect, useId, useRef, useSyncExternalStore } from "react";

import { hasCanvasSlot, releaseCanvasSlot, requestCanvasSlot, setCanvasSlotVisibility, subscribeCanvasSlots } from "./canvas-registry";

const noSlotOnServer = () => false;

/**
 * Holds one of the site's live-canvas slots while `isWanted` is true and returns whether the slot
 * is granted. The slot is given back when `isWanted` turns false or the component unmounts (also
 * when a route is hidden in <Activity>, whose effects are cleaned up).
 *
 * `isVisible` says whether the stage is on screen now. While a stage on screen waits, the oldest
 * holder that is off screen loses its slot (the slot then reads false again and the stage waits in
 * line); a stage on screen is never evicted. Leave it at true when the stage cannot tell.
 */
export function useCanvasSlot(isWanted: boolean, isVisible = true): boolean {
  const id = useId();
  // The request reads the latest visibility without asking again each time it changes.
  const visibleRef = useRef(isVisible);

  useEffect(() => {
    visibleRef.current = isVisible;
    if (isWanted) setCanvasSlotVisibility(id, isVisible);
  }, [id, isWanted, isVisible]);

  useEffect(() => {
    if (!isWanted) return;
    requestCanvasSlot(id, visibleRef.current);
    return () => releaseCanvasSlot(id);
  }, [id, isWanted]);

  const isGranted = useSyncExternalStore(subscribeCanvasSlots, () => hasCanvasSlot(id), noSlotOnServer);
  return isWanted && isGranted;
}
