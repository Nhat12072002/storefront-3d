"use client";

import { useEffect, useEffectEvent } from "react";

import { ManagedCanvas } from "../canvas/managed-canvas";
import type { StageFailure } from "../canvas/use-live-stage";
import { DEFAULT_VIEW_PRESETS } from "../stage/camera-fit";
import { widenFov } from "../viewer/lens";
import { HERO_LENS_WIDEN } from "./hero-frame";
import { HeroScene, type HeroSceneProps } from "./hero-scene";

export interface HeroLiveCanvasProps extends HeroSceneProps {
  /** On screen and the tab visible: render on demand. Otherwise paused. */
  isActive: boolean;
  onFailure: (failure: StageFailure) => void;
  /** The canvas went away (scrolled far off, failed, or the page was hidden): show the still. */
  onLost: () => void;
}

/** First lens of the camera; the scene widens the framed view's own lens once it has measured. */
const INITIAL_FOV = widenFov(DEFAULT_VIEW_PRESETS.hero.fov, HERO_LENS_WIDEN);

/**
 * Entry of the lazy 3D chunk of the home hero: one managed canvas (budgeted, paused offscreen,
 * disposed on unmount) holding the hero scene. Like every managed canvas it draws nothing until
 * the scene's shaders have compiled, so the page never freezes for them; a swatch change (the
 * compile key) holds the last frame until the new colourway's programs have linked. It never takes pointer
 * events: the page under and around it (swatches, links) stays usable, and the motion reads the
 * pointer from the window.
 */
export function HeroLiveCanvas({ isActive, onFailure, onLost, ...scene }: HeroLiveCanvasProps) {
  const reportLost = useEffectEvent(onLost);

  useEffect(() => () => reportLost(), []);

  return (
    <ManagedCanvas
      isActive={isActive}
      quality={scene.quality}
      fov={INITIAL_FOV}
      onFailure={onFailure}
      compileKey={scene.colorKey}
      stage="hero"
      className="pointer-events-none!"
    >
      <HeroScene {...scene} />
    </ManagedCanvas>
  );
}
