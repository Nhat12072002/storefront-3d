"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore, type RefObject } from "react";

import type { LiveStage } from "@/components/three/canvas/use-live-stage";
import { useStageQuality } from "@/components/three/canvas/use-stage-quality";
import { HERO_CANVAS_BLEED } from "@/components/three/hero/hero-frame";
import type { PlatterSpeed } from "@/components/three/turn/platter-spin";
import type { TurnChannel } from "@/components/three/turn/turn-channel";
import type { ModelDescriptor } from "@/lib/three/model-descriptor";
import { cn } from "@/lib/utils";

const loadTurnCanvas = () => import("@/components/three/turn/turn-canvas").then((module) => module.TurnCanvas);
const TurnCanvas = dynamic(loadTurnCanvas, { ssr: false });

/**
 * Starts downloading the 3D chunk while the stage waits for a canvas slot, so the canvas mounts
 * the moment it gets one.
 */
export function preloadTurnCanvas(): void {
  loadTurnCanvas().catch(() => undefined);
}

const BLEED_INSET = `${-HERO_CANVAS_BLEED * 100}%`;

function subscribeToPageVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}
const isPageVisible = () => document.visibilityState === "visible";
const isVisibleOnServer = () => true;

interface TurnLiveProps {
  stage: LiveStage;
  model: ModelDescriptor;
  colorKey: string;
  dimensions: string;
  channelRef: RefObject<TurnChannel>;
  platterSpeed: PlatterSpeed;
  /** The canvas is faded in over the stills (it stays transparent until its first pose is ready). */
  isShown: boolean;
  /** Length of the fade in, from the stage (long over a matching still, short over a different one). */
  fadeMs: number;
  onReady: () => void;
  onLost: () => void;
}

/**
 * The live layer of One turn's stage. The 3D chunk is fetched only once the stage rules grant a
 * canvas (hardware WebGL, the canvas budget, near the viewport, no earlier failure). The canvas
 * reaches 10% past the square on every side with a lens widened to match (as the hero's does), so
 * the product inside the square matches the still and its shadow never meets an edge during the
 * turn. Paused offscreen and in a hidden tab.
 */
export function TurnLive({ stage, model, isShown, fadeMs, onReady, onLost, ...scene }: TurnLiveProps) {
  const quality = useStageQuality();
  const isPageShown = useSyncExternalStore(subscribeToPageVisibility, isPageVisible, isVisibleOnServer);

  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute transition-opacity ease-out", isShown ? "opacity-100" : "opacity-0")}
      style={{ inset: BLEED_INSET, transitionDuration: `${fadeMs}ms` }}
    >
      {stage.isLive ? (
        <TurnCanvas
          {...scene}
          descriptor={model}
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
