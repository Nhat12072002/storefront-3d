"use client";

import { useEffect, useId, useSyncExternalStore } from "react";

import { hasCanvasSlot, releaseCanvasSlot, requestCanvasSlot, subscribeCanvasSlots } from "./canvas-registry";

const noSlotOnServer = () => false;

/**
 * Holds one of the site's live-canvas slots while `isWanted` is true and returns whether the slot
 * is granted. The slot is given back when `isWanted` turns false or the component unmounts (also
 * when a route is hidden in <Activity>, whose effects are cleaned up).
 */
export function useCanvasSlot(isWanted: boolean): boolean {
  const id = useId();

  useEffect(() => {
    if (!isWanted) return;
    requestCanvasSlot(id);
    return () => releaseCanvasSlot(id);
  }, [id, isWanted]);

  const isGranted = useSyncExternalStore(subscribeCanvasSlots, () => hasCanvasSlot(id), noSlotOnServer);
  return isWanted && isGranted;
}
