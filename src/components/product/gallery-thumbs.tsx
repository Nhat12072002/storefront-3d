"use client";

import { useRef, useSyncExternalStore, type PointerEvent } from "react";

import { DURATION } from "@/components/motion/tokens";
import { useReveal } from "@/components/motion/use-reveal";
import { useStaticMotion } from "@/components/motion/use-static-motion";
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
 * The near half of the orbit draws itself in once, the arc and then its arrowhead, when the
 * thumbnail first shows (or first scrolls into view: data-orbit="pending" holds it until then).
 * It waits unseen until the page has hydrated, so it never plays offscreen before anyone can see
 * it; under motion-still (which includes no scripting) and in an automated browser it is simply
 * there. The shapes plot with `--animate-plot` (pathLength 1), at the pace of the site's line work.
 */
type OrbitDraw = "waiting" | "drawing" | "none";
const ORBIT_WAITING = "[stroke-dasharray:1_1] [stroke-dashoffset:1] motion-still:[stroke-dashoffset:0]";
const ORBIT_DRAWING = cn(ORBIT_WAITING, "animate-plot motion-still:animate-none group-data-[orbit=pending]/thumb:[animation-play-state:paused]");
const ORBIT_CLASSES: Record<OrbitDraw, string | undefined> = { waiting: ORBIT_WAITING, drawing: ORBIT_DRAWING, none: undefined };
const ORBIT_DRAW_MS = DURATION.draw * 1000;
/** The arrowhead lands as the arc ends. */
const ARROW_DELAY_MS = ORBIT_DRAW_MS - 250;
const ARROW_DRAW_MS = 350;

/**
 * The orbit a turntable would draw around the product, in blueprint. As on a technical drawing the
 * half that passes behind the product is a dashed hidden line (drawn under the picture) and the
 * near half is solid with an arrowhead (drawn over it).
 */
function OrbitLine({ half, draw = "none" }: { half: "far" | "near"; draw?: OrbitDraw }) {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1, vectorEffect: "non-scaling-stroke" } as const;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className="pointer-events-none absolute inset-0 size-full text-accent-line">
      {half === "far" ? (
        <path d="M10 60 A40 12 0 0 1 90 60" strokeDasharray="2.5 2.5" {...stroke} />
      ) : (
        <>
          <path
            d="M90 60 A40 12 0 0 1 12.4 64.1"
            pathLength={1}
            strokeLinecap="round"
            className={ORBIT_CLASSES[draw]}
            style={draw === "drawing" ? { animationDuration: `${ORBIT_DRAW_MS}ms` } : undefined}
            {...stroke}
          />
          <path
            d="M14.7 69.6 L12.4 64.1 L18.3 65.3"
            pathLength={1}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={ORBIT_CLASSES[draw]}
            style={draw === "drawing" ? { animationDelay: `${ARROW_DELAY_MS}ms`, animationDuration: `${ARROW_DRAW_MS}ms` } : undefined}
            {...stroke}
          />
        </>
      )}
    </svg>
  );
}

// Whether the page has hydrated: false on the server and while hydrating, true after. Never changes after.
const subscribeNever = () => () => undefined;
const isHydratedOnClient = () => true;
const isHydratedOnServer = () => false;

interface LiveThumbProps {
  /** Front still of the colour, drawn inside the orbit. */
  posterUrl: string | null;
  isSelected: boolean;
  onSelect: () => void;
  className?: string;
}

/**
 * The thumbnail that opens the live 3D view, labelled "360°" (its name, "360° 3D view", says the
 * same aloud). Resting a mouse on it (or focusing it) starts the viewer download, so the click
 * rarely waits; a touch only loads it on the tap itself.
 */
export function LiveThumb({ posterUrl, isSelected, onSelect, className }: LiveThumbProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const isStatic = useStaticMotion();
  const isHydrated = useSyncExternalStore(subscribeNever, isHydratedOnClient, isHydratedOnServer);
  const draw: OrbitDraw = !isHydrated ? "waiting" : isStatic ? "none" : "drawing";
  useReveal(ref, { attribute: "data-orbit", isEnabled: !isStatic });

  const handlePointerEnter = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse") preloadLiveView();
  };

  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      onPointerEnter={handlePointerEnter}
      onFocus={preloadLiveView}
      aria-pressed={isSelected}
      aria-label="360° 3D view"
      className={cn(THUMB_CLASSES, thumbState(isSelected), className)}
    >
      <OrbitLine half="far" />
      {posterUrl ? (
        <CutoutImage src={posterUrl} alt="" sizes={THUMB_SIZES} className="p-[22%] transition-transform duration-slow ease-out group-hover/thumb:scale-[1.04]" />
      ) : null}
      <OrbitLine half="near" draw={draw} />
      <span className={cn(LABEL_CLASSES, "text-accent")}>360°</span>
    </button>
  );
}
