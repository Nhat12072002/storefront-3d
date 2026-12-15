"use client";

import { useEffect, useState, type RefObject } from "react";

import { prefersReducedMotion } from "@/components/motion/tokens";

import { measureRail, nearestSlide, scrollLeftForSlide, type RailMetrics } from "./rail-geometry";

/** A press that moves less than this is a click, not a drag. */
const DRAG_THRESHOLD_PX = 6;
/** Fallback for browsers without `scrollend`: when the settle after a drag is surely over. */
const SETTLE_FALLBACK_MS = 700;
const DRAGGING_ATTRIBUTE = "data-dragging";

export type RailState = Pick<
  RailMetrics,
  "canGoBack" | "canGoForward" | "lastVisible" | "firstVisible" | "perView" | "isScrollable"
>;

/**
 * The state before the first measurement, which only runs once the page has hydrated. A rail with
 * more slides than its widest view shows scrolls at every width, so it starts out scrollable: the
 * server renders its controls and progress hairline in place, and the page does not grow when it
 * hydrates. A shorter rail may or may not scroll, depending on the width, and waits for the
 * measurement. `lastVisible` 0 means not measured yet: the counter keeps its place, blank.
 */
function initialState(slideCount: number, mostInView: number): RailState {
  const isScrollable = slideCount > mostInView;
  return { canGoBack: false, canGoForward: isScrollable, lastVisible: 0, firstVisible: 0, perView: 1, isScrollable };
}

function isSameState(a: RailState, b: RailState): boolean {
  return (Object.keys(a) as Array<keyof RailState>).every((key) => a[key] === b[key]);
}

/**
 * Follows a rail's scroll position: arrow states and counter as React state (only when they
 * change), the progress hairline as CSS custom properties on `root` (every frame, no re-render).
 * `mostInView` is the most slides a view of the rail shows at any width.
 */
export function useRailState(
  trackRef: RefObject<HTMLElement | null>,
  rootRef: RefObject<HTMLElement | null>,
  slideCount: number,
  mostInView: number,
): RailState {
  const [state, setState] = useState<RailState>(() => initialState(slideCount, mostInView));

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frameId = 0;
    const measure = () => {
      frameId = 0;
      const { thumb, progress, ...next } = measureRail(track);
      rootRef.current?.style.setProperty("--rail-thumb", thumb.toFixed(4));
      rootRef.current?.style.setProperty("--rail-progress", progress.toFixed(4));
      setState((previous) => (isSameState(previous, next) ? previous : next));
    };
    const schedule = () => {
      if (frameId === 0) frameId = requestAnimationFrame(measure);
    };
    const resizeObserver = new ResizeObserver(schedule);
    resizeObserver.observe(track);
    track.addEventListener("scroll", schedule, { passive: true });
    schedule();
    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      track.removeEventListener("scroll", schedule);
    };
  }, [trackRef, rootRef, slideCount]);

  return state;
}

/** Smoothly scrolls the rail so `index` sits at the start of the view (instantly under reduced motion). */
export function scrollRailTo(track: HTMLElement, index: number): void {
  track.scrollTo({ left: scrollLeftForSlide(track, index), behavior: prefersReducedMotion() ? "instant" : "smooth" });
}

interface DragState {
  session: { pointerId: number; startX: number; startScroll: number; hasMoved: boolean } | null;
  shouldSwallowClick: boolean;
}

type ListenerEntry = [type: string, listener: (event: Event) => void, capture?: boolean];

/** Ends a drag: glide to the nearest slide, then hand control back to scroll snapping. */
function settleAfterDrag(track: HTMLElement): void {
  const release = () => track.removeAttribute(DRAGGING_ATTRIBUTE);
  track.addEventListener("scrollend", release, { once: true });
  window.setTimeout(release, SETTLE_FALLBACK_MS);
  scrollRailTo(track, nearestSlide(track));
}

function pointerListeners(track: HTMLElement, state: DragState): ListenerEntry[] {
  const handleDown = (event: Event) => {
    if (!(event instanceof PointerEvent) || event.pointerType !== "mouse" || event.button !== 0) return;
    state.session = { pointerId: event.pointerId, startX: event.clientX, startScroll: track.scrollLeft, hasMoved: false };
  };
  const handleMove = (event: Event) => {
    const { session } = state;
    if (!(event instanceof PointerEvent) || !session || event.pointerId !== session.pointerId) return;
    const deltaX = event.clientX - session.startX;
    if (!session.hasMoved && Math.abs(deltaX) < DRAG_THRESHOLD_PX) return;
    if (!session.hasMoved) {
      session.hasMoved = true;
      track.setPointerCapture(event.pointerId);
      track.setAttribute(DRAGGING_ATTRIBUTE, "");
    }
    track.scrollLeft = session.startScroll - deltaX;
  };
  const handleUp = () => {
    if (state.session?.hasMoved) {
      state.shouldSwallowClick = true;
      settleAfterDrag(track);
    }
    state.session = null;
  };
  return [
    ["pointerdown", handleDown],
    ["pointermove", handleMove],
    ["pointerup", handleUp],
    ["pointercancel", handleUp],
  ];
}

/** The click that ends a drag must not open the card under the pointer; native link drags are off. */
function clickListeners(state: DragState): ListenerEntry[] {
  const handleClick = (event: Event) => {
    if (!state.shouldSwallowClick) return;
    state.shouldSwallowClick = false;
    event.preventDefault();
    event.stopPropagation();
  };
  return [
    ["click", handleClick, true],
    ["dragstart", (event: Event) => event.preventDefault()],
  ];
}

/**
 * Mouse drag for a scroll-snap rail (touch and trackpads scroll natively). Snapping is paused while
 * dragging, the rail glides to the nearest slide on release, and the click that ends a drag is
 * swallowed so it does not open the card under the pointer.
 */
export function useDragScroll(trackRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const state: DragState = { session: null, shouldSwallowClick: false };
    const listeners = [...pointerListeners(track, state), ...clickListeners(state)];
    listeners.forEach(([type, listener, capture]) => track.addEventListener(type, listener, capture));
    return () => listeners.forEach(([type, listener, capture]) => track.removeEventListener(type, listener, capture));
  }, [trackRef]);
}
