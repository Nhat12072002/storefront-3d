"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore, type RefObject } from "react";

import { useLiveStage } from "@/components/three/canvas/use-live-stage";
import { useStageQuality } from "@/components/three/canvas/use-stage-quality";
import { HERO_CANVAS_BLEED, type CalloutPoint } from "@/components/three/hero/hero-frame";
import type { ModelDescriptor } from "@/lib/three/model-descriptor";
import { cn } from "@/lib/utils";

const HeroLiveCanvas = dynamic(() => import("@/components/three/hero/hero-live-canvas").then((module) => module.HeroLiveCanvas), {
  ssr: false,
});

/** Length of the cross-fade from the still to the live canvas. */
export const CROSS_FADE_MS = 900;

const STAGE_KEY = "home-hero";
const BLEED_INSET = `${-HERO_CANVAS_BLEED * 100}%`;

function subscribeToPageVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}
const isPageVisible = () => document.visibilityState === "visible";
const isVisibleOnServer = () => true;

export interface HeroLiveProps {
  figure: RefObject<HTMLDivElement | null>;
  model: ModelDescriptor;
  colorKey: string;
  dimensions: string | null;
  /** The canvas is faded in over the stills (it stays transparent until its first frame is ready). */
  isShown: boolean;
  isMotionEnabled: boolean;
  callouts: readonly CalloutPoint[];
  calloutLayers: RefObject<Array<HTMLElement | null>>;
  onReady: () => void;
  onLost: () => void;
}

/**
 * The live layer of the hero figure, mounted once the gate has opened. It asks the 3D stage rules
 * whether a canvas may run here (hardware WebGL, the canvas budget, near the viewport, no earlier
 * failure), fetches the 3D chunk only then, and lays the canvas over the stills, reaching past
 * the square on every side so the product never meets an edge. Paused offscreen and in a hidden tab.
 */
export function HeroLive({ figure, model, isShown, onReady, onLost, ...scene }: HeroLiveProps) {
  const stage = useLiveStage(figure, { hasModel: true, resetKey: STAGE_KEY });
  const quality = useStageQuality();
  const isPageShown = useSyncExternalStore(subscribeToPageVisibility, isPageVisible, isVisibleOnServer);

  return (
    <div
      aria-hidden="true"
      data-still-reason={stage.reason ?? undefined}
      className={cn("pointer-events-none absolute transition-opacity ease-out", isShown ? "opacity-100" : "opacity-0")}
      style={{ inset: BLEED_INSET, transitionDuration: `${CROSS_FADE_MS}ms` }}
    >
      {stage.isLive ? (
        <HeroLiveCanvas
          {...scene}
          descriptor={model}
          figure={figure}
          quality={quality}
          isActive={stage.isVisible && isPageShown}
          onFailure={stage.reportFailure}
          onReady={onReady}
          onLost={onLost}
        />
      ) : null}
    </div>
  );
}
