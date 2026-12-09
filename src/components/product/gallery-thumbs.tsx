"use client";

import type { PointerEvent } from "react";

import { preloadLiveView } from "@/components/three/viewer/live-view";
import { cn, padFigure } from "@/lib/utils";

import { CutoutImage } from "./cutout-image";

const THUMB_SIZES = "(min-width: 1024px) 10vw, 22vw";

const THUMB_CLASSES =
  "group/thumb relative block aspect-square w-full overflow-hidden rounded-xs ground-surface transition-shadow duration-fast";

/** Sheet numbers sit in the top corner: products stand on the ground, so the top is the empty part of a render. */
const LABEL_CLASSES = "absolute top-1.5 left-2 type-label";

function thumbState(isSelected: boolean): string {
  return isSelected ? "shadow-[inset_0_0_0_1px_var(--color-accent-line)]" : "hover:shadow-[inset_0_0_0_1px_var(--color-line-strong)]";
}

interface StillThumbProps {
  url: string;
  /** Short name of the view: "Front". */
  label: string;
  index: number;
  isSelected: boolean;
  onSelect: () => void;
}

/** One rendered view of the colour, numbered as on the sheet: "01". */
export function StillThumb({ url, label, index, isSelected, onSelect }: StillThumbProps) {
  return (
    <button type="button" onClick={onSelect} aria-pressed={isSelected} aria-label={`${label} view`} className={cn(THUMB_CLASSES, thumbState(isSelected))}>
      <CutoutImage src={url} alt="" sizes={THUMB_SIZES} className="p-[10%]" />
      <span className={cn(LABEL_CLASSES, "text-fg-muted max-sm:hidden")}>{padFigure(index + 1)}</span>
    </button>
  );
}

/**
 * The orbit a turntable would draw around the product, in blueprint. As on a technical drawing the
 * half that passes behind the product is a dashed hidden line (drawn under the picture) and the
 * near half is solid with an arrowhead (drawn over it).
 */
function OrbitLine({ half }: { half: "far" | "near" }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className="pointer-events-none absolute inset-0 size-full text-accent-line">
      {half === "far" ? (
        <path d="M10 60 A40 12 0 0 1 90 60" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2.5 2.5" vectorEffect="non-scaling-stroke" />
      ) : (
        <path
          d="M90 60 A40 12 0 0 1 12.4 64.1 M14.7 69.6 L12.4 64.1 L18.3 65.3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

interface LiveThumbProps {
  /** Front still of the colour, drawn inside the orbit. */
  posterUrl: string | null;
  isSelected: boolean;
  onSelect: () => void;
  className?: string;
}

/**
 * The thumbnail that opens the live 3D view. Resting a mouse on it (or focusing it) starts the
 * viewer download, so the click rarely waits; a touch only loads it on the tap itself.
 */
export function LiveThumb({ posterUrl, isSelected, onSelect, className }: LiveThumbProps) {
  const handlePointerEnter = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse") preloadLiveView();
  };

  return (
    <button
      type="button"
      onClick={onSelect}
      onPointerEnter={handlePointerEnter}
      onFocus={preloadLiveView}
      aria-pressed={isSelected}
      aria-label="3D view"
      className={cn(THUMB_CLASSES, thumbState(isSelected), className)}
    >
      <OrbitLine half="far" />
      {posterUrl ? (
        <CutoutImage src={posterUrl} alt="" sizes={THUMB_SIZES} className="p-[22%] transition-transform duration-slow ease-out group-hover/thumb:scale-[1.04]" />
      ) : null}
      <OrbitLine half="near" />
      <span className={cn(LABEL_CLASSES, "text-accent")}>3D</span>
    </button>
  );
}
