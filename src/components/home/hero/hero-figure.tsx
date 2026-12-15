"use client";

import { Pause, Play } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { useMotionPaused } from "@/components/motion/motion-pause-store";
import type { CalloutPoint } from "@/components/three/hero/hero-frame";
import { hasLiveView } from "@/components/three/viewer/viewer-support";
import { Annotation } from "@/components/ui/annotation";
import { ICON_PROPS } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import type { ModelDescriptor } from "@/lib/three/model-descriptor";
import { cn } from "@/lib/utils";

import { CROSS_FADE_MS, HeroLive } from "./hero-live";
import type { HeroColorway } from "./hero-product";
import { useHeroLiveGate } from "./use-hero-live-gate";

/** Callouts placed on the hero view of the Sotto One (percent of the square picture). */
const CALLOUTS = [
  { label: "Anodised aluminium", detail: "Cups and yokes", x: 27.5, y: 50, side: "left" },
  { label: "Stainless steel core", detail: "Headband", x: 70, y: 21, side: "right" },
  { label: "Volume dial", detail: "Right cup", x: 81.5, y: 69, side: "right" },
  { label: "Memory-foam cushions", detail: "Magnetic, replaceable", x: 18.5, y: 71, side: "left" },
] as const;

const CALLOUT_POINTS: readonly CalloutPoint[] = CALLOUTS.map(({ x, y }) => ({ x, y }));

const FIRST_CALLOUT_DELAY_MS = 900;
const CALLOUT_STEP_MS = 220;

/**
 * still: the cut-outs (first paint, and the view wherever live 3D does not run);
 * fading: the live canvas, drawn in the resting pose, fades in over the identical still;
 * live: the stills are hidden and the motion runs.
 */
type HeroView = "still" | "fading" | "live";

interface HeroFigureProps {
  colorways: HeroColorway[];
  activeKey: string;
  initialKey: string;
  /** The flagship's 3D descriptor; null keeps the stills. */
  model: ModelDescriptor | null;
  dimensions: string;
}

/**
 * The flagship's square picture. The cut-out of each colourway is stacked and cross-faded, so
 * switching is instant; blueprint callouts draw in on load. On capable devices, once the page is
 * idle, a live 3D view of the same pose fades in over the stills and takes over: it drifts, turns
 * toward the pointer and opens as the hero scrolls away, and the callouts ride with their parts.
 * A pause button stops the motion, for the rest of the visit (useMotionPaused).
 */
export function HeroFigure({ colorways, activeKey, initialKey, model, dimensions }: HeroFigureProps) {
  const figureRef = useRef<HTMLDivElement>(null);
  const calloutLayers = useRef<Array<HTMLElement | null>>([]);
  // A family withheld from 3D (PLACEHOLDER_FAMILIES) keeps its stills here too.
  const liveModel = hasLiveView(model) ? model : null;
  const isGateOpen = useHeroLiveGate(liveModel !== null);
  const [view, setView] = useState<HeroView>("still");
  // The visit's pause flag: paused here, the platter and the viewer's intro stay still too.
  const [isPaused, setIsPaused] = useMotionPaused();
  const isLive = view === "live";

  useEffect(() => {
    if (view !== "fading") return;
    const timer = window.setTimeout(() => setView("live"), CROSS_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [view]);

  const handleReady = useCallback(() => setView((current) => (current === "still" ? "fading" : current)), []);
  const handleLost = useCallback(() => setView("still"), []);

  return (
    <div ref={figureRef} data-hero-view={view} className="@container relative aspect-square w-full">
      <div className={cn("absolute inset-0", isLive && "opacity-0")}>
        {colorways.map((colorway) => {
          const isActive = colorway.key === activeKey;
          return (
            <Image
              key={colorway.key}
              src={colorway.src}
              alt={isActive ? colorway.alt : ""}
              aria-hidden={isActive ? undefined : true}
              fill
              sizes="(min-width: 1024px) 56vw, 100vw"
              quality={90}
              preload={colorway.key === initialKey}
              className={cn(
                "object-contain transition-[opacity,scale] duration-slow ease-out",
                isActive ? "scale-100 opacity-100" : "scale-[0.985] opacity-0",
              )}
            />
          );
        })}
      </div>

      {isGateOpen && liveModel ? (
        <HeroLive
          figure={figureRef}
          model={liveModel}
          colorKey={activeKey}
          dimensions={dimensions}
          isShown={view !== "still"}
          isMotionEnabled={isLive && !isPaused}
          callouts={CALLOUT_POINTS}
          calloutLayers={calloutLayers}
          onReady={handleReady}
          onLost={handleLost}
        />
      ) : null}

      {/* From lg to xl the picture overlaps the headline's column and reaches the page's edge: the
          callouts would run into the headline or off the screen (sooner with a wide display or
          mono face from the appearance), so they wait for xl. */}
      <div className="absolute inset-0 hidden md:block lg:max-xl:hidden">
        {CALLOUTS.map((callout, index) => (
          <div
            key={callout.label}
            ref={(layer) => {
              calloutLayers.current[index] = layer;
            }}
            className="absolute inset-0"
          >
            <Annotation
              label={callout.label}
              detail={callout.detail}
              x={callout.x}
              y={callout.y}
              side={callout.side}
              reveal="load"
              delay={FIRST_CALLOUT_DELAY_MS + index * CALLOUT_STEP_MS}
              leaderClassName="w-[7cqw]"
            />
          </div>
        ))}
      </div>

      {isLive ? (
        <IconButton
          label={isPaused ? "Resume motion" : "Pause motion"}
          icon={isPaused ? <Play {...ICON_PROPS} className="size-4" /> : <Pause {...ICON_PROPS} className="size-4" />}
          variant="outline"
          shape="circle"
          onClick={() => setIsPaused(!isPaused)}
          className="absolute right-0 bottom-0 animate-fade"
        />
      ) : null}
    </div>
  );
}
