"use client";

import { useEffect, type RefObject } from "react";

import { FINE_POINTER_QUERY, prefersReducedMotion } from "@/components/motion/tokens";

/** Pixels the pointer must travel before a press becomes a drag (below it, a click stays a click). */
const DRAG_THRESHOLD_PX = 6;
const DRAGGING_ATTRIBUTE = "data-dragging";

interface DragState {
  pointerId: number | null;
  startX: number;
  startScroll: number;
  isDragging: boolean;
  shouldSwallowClick: boolean;
}

/** Left offset of the item nearest to the current scroll position, for settling after a drag. */
function nearestItemOffset(scroller: HTMLElement): number {
  const padding = Number.parseFloat(getComputedStyle(scroller).scrollPaddingInlineStart) || 0;
  const target = scroller.scrollLeft + padding;
  const offsets = Array.from(scroller.children, (child) => (child instanceof HTMLElement ? child.offsetLeft : 0));
  const nearest = offsets.reduce(
    (best, offset) => (Math.abs(offset - target) < Math.abs(best - target) ? offset : best),
    offsets[0] ?? 0,
  );
  return nearest - padding;
}

function endDrag(scroller: HTMLElement, state: DragState, pointerId: number): void {
  state.isDragging = false;
  state.shouldSwallowClick = true;
  scroller.removeAttribute(DRAGGING_ATTRIBUTE);
  if (scroller.hasPointerCapture(pointerId)) scroller.releasePointerCapture(pointerId);
  const behavior: ScrollBehavior = prefersReducedMotion() ? "instant" : "smooth";
  scroller.scrollTo({ left: nearestItemOffset(scroller), behavior });
}

/** Pointer handlers for one scroller; they share the state of the current press. */
function createDragHandlers(scroller: HTMLElement) {
  const state: DragState = { pointerId: null, startX: 0, startScroll: 0, isDragging: false, shouldSwallowClick: false };

  return {
    pointerdown: (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      state.pointerId = event.pointerId;
      state.startX = event.clientX;
      state.startScroll = scroller.scrollLeft;
    },
    pointermove: (event: PointerEvent) => {
      if (state.pointerId !== event.pointerId) return;
      const distance = event.clientX - state.startX;
      if (!state.isDragging && Math.abs(distance) > DRAG_THRESHOLD_PX) {
        state.isDragging = true;
        scroller.setPointerCapture(event.pointerId);
        scroller.setAttribute(DRAGGING_ATTRIBUTE, "");
      }
      if (state.isDragging) scroller.scrollLeft = state.startScroll - distance;
    },
    pointerup: (event: PointerEvent) => {
      if (state.pointerId !== event.pointerId) return;
      state.pointerId = null;
      if (state.isDragging) endDrag(scroller, state, event.pointerId);
    },
    click: (event: MouseEvent) => {
      if (!state.shouldSwallowClick) return;
      state.shouldSwallowClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

/**
 * Lets a mouse drag a horizontal scroller, the way a finger already can. A press only becomes a
 * drag after a few pixels, so plain clicks on the links inside still work; the click that ends a
 * drag is swallowed. Snapping pauses while dragging (`data-dragging`, styled by the caller) and the
 * strip settles on the nearest item when the button is released.
 */
export function useDragScroll(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const scroller = ref.current;
    if (!scroller || !window.matchMedia(FINE_POINTER_QUERY).matches) return;

    const handlers = createDragHandlers(scroller);
    scroller.addEventListener("pointerdown", handlers.pointerdown);
    scroller.addEventListener("pointermove", handlers.pointermove);
    scroller.addEventListener("pointerup", handlers.pointerup);
    scroller.addEventListener("pointercancel", handlers.pointerup);
    // Capture phase: the swallowed click must never reach the link under the pointer.
    scroller.addEventListener("click", handlers.click, true);
    return () => {
      scroller.removeEventListener("pointerdown", handlers.pointerdown);
      scroller.removeEventListener("pointermove", handlers.pointermove);
      scroller.removeEventListener("pointerup", handlers.pointerup);
      scroller.removeEventListener("pointercancel", handlers.pointerup);
      scroller.removeEventListener("click", handlers.click, true);
      scroller.removeAttribute(DRAGGING_ATTRIBUTE);
    };
  }, [ref]);
}
