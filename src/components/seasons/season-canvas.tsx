"use client";

import { useEffect, useRef, useState } from "react";

import type { Intensity } from "@/domain/seasons/kinds";

import type { DrawnEffect } from "./effect-engine";

export interface SeasonCanvasProps {
  effect: DrawnEffect;
  intensity: Intensity;
  ink: string;
  /** Draw once and hold still. */
  still: boolean;
}

/** On the header the layer starts below (the store's sticky header, the checkout's header). */
export const SEASON_ANCHOR_ATTRIBUTE = "data-season-anchor";

/** Resolves once the page has loaded and the main thread has a quiet moment. */
function whenSettled(): Promise<void> {
  return new Promise((resolve) => {
    const idle = () => {
      // Safari has no requestIdleCallback.
      if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(() => resolve(), { timeout: 2500 });
      else window.setTimeout(resolve, 300);
    };
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  });
}

/**
 * The effect's canvas: fixed over the viewport, under the sticky header and every overlay, never
 * taking a pointer and hidden from assistive technology. The engine is a chunk of its own, fetched
 * only when a season with an effect shows and only once the page has loaded and gone idle, so it
 * never competes with the page's largest paint or a first tap. The canvas fades in once drawing.
 * The stage keys it by its props, so a new season or setting starts a fresh canvas.
 *
 * Beside it, an empty box laid out as the page's column (the Container's width and margins)
 * tells the engine where the column starts, so lanterns hang in the margins and never over words.
 */
export function SeasonCanvas({ effect, intensity, ink, still }: SeasonCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | null = null;
    void whenSettled()
      .then(() => import("./effect-engine"))
      .then(({ startEffect }) => {
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        // A layout Next keeps hidden still has its header in the document: take the one shown.
        const anchor = [...document.querySelectorAll(`[${SEASON_ANCHOR_ATTRIBUTE}]`)].find((element) => element.getClientRects().length > 0) ?? null;
        const inset = () => {
          const column = columnRef.current;
          if (!column) return 0;
          return column.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(column).paddingLeft);
        };
        stop = startEffect(canvas, { kind: effect, intensity, ink, still, anchor, inset }).stop;
        setIsDrawing(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [effect, intensity, ink, still]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-season-canvas={effect}
        data-still={still ? "true" : undefined}
        data-drawing={isDrawing ? "true" : undefined}
        className="pointer-events-none fixed inset-0 z-effect block size-full opacity-0 transition-opacity duration-reveal ease-out data-drawing:opacity-100"
      />
      <div aria-hidden="true" className="pointer-events-none invisible fixed inset-x-0 top-0 h-0">
        <div ref={columnRef} className="mx-auto h-0 w-full max-w-page px-margin" />
      </div>
    </>
  );
}
