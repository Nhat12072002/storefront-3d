"use client";

import { useEffect, useRef } from "react";

import type { Hex } from "@/domain/appearance";
import type { EffectKind, Intensity } from "@/domain/seasons";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

export interface EffectPreviewProps {
  kind: EffectKind;
  intensity: Intensity;
  /** The ink as the store draws it (fitted to the ground). */
  ink: Hex;
  /** The store's page ground and the text on it. */
  ground: Hex;
  text: Hex;
  label: string;
}

/**
 * The effect as the store draws it, in a small frame on the store's ground: the same engine and
 * the same ink, at the chosen intensity (the frame is smaller than a screen, so it holds fewer
 * shapes). Mounted only while its season is open. With motion reduced it shows one still frame.
 */
export function EffectPreview({ kind, intensity, ink, ground, text, label }: EffectPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isReduced = useReducedMotion();

  useEffect(() => {
    if (kind === "none") return;
    let cancelled = false;
    let stop: (() => void) | null = null;
    void import("@/components/seasons/effect-engine").then(({ startEffect }) => {
      if (cancelled || !canvasRef.current) return;
      stop = startEffect(canvasRef.current, { kind, intensity, ink, still: isReduced, anchor: null, fadeOnScroll: false }).stop;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [kind, intensity, ink, isReduced]);

  return (
    <figure className="flex flex-col gap-2">
      <div className="relative h-44 overflow-hidden rounded-xs border border-line" style={{ backgroundColor: ground }}>
        {kind === "none" ? (
          <p className="absolute inset-0 grid place-content-center px-6 text-center text-small" style={{ color: text }}>
            No effect: the ribbon and the accent only.
          </p>
        ) : (
          <canvas ref={canvasRef} role="img" aria-label={label} className="absolute inset-0 block size-full" />
        )}
      </div>
      <figcaption className="text-caption text-fg-muted">
        {isReduced
          ? "Motion is reduced on this device, so the frame holds still. Falling effects draw nothing for visitors who reduce motion; lanterns hang still."
          : "As drawn on the store's ground, at this intensity. A full screen holds more shapes."}
      </figcaption>
    </figure>
  );
}
