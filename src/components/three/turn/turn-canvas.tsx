"use client";

import { useEffect, useEffectEvent } from "react";

import { ManagedCanvas } from "../canvas/managed-canvas";
import type { StageFailure } from "../canvas/use-live-stage";
import { HERO_LENS_WIDEN } from "../hero/hero-frame";
import { DEFAULT_VIEW_PRESETS } from "../stage/camera-fit";
import { widenFov } from "../viewer/lens";
import { TurnScene, type TurnSceneProps } from "./turn-scene";

export interface TurnCanvasProps extends TurnSceneProps {
  /** On screen and the tab visible: render on demand. Otherwise paused (the platter included). */
  isActive: boolean;
  onFailure: (failure: StageFailure) => void;
  /** The canvas went away (scrolled far off, failed, or the page was hidden): show the stills. */
  onLost: () => void;
}

/** Name of the stage in the `sotto:3d` performance marks. */
const STAGE_NAME = "one-turn";
/** First lens of the camera; the rig sets the still's own lens, widened, once it has measured. */
const INITIAL_FOV = widenFov(DEFAULT_VIEW_PRESETS.hero.fov, HERO_LENS_WIDEN);

/**
 * Entry of One turn's lazy 3D chunk (loaded with next/dynamic when the section nears the
 * viewport): one managed canvas (budgeted, paused offscreen, disposed on unmount) holding the turn
 * scene. Like every managed canvas it draws nothing until the scene's shaders have compiled, and a
 * finish swap holds the last frame until the new colourway's have (the compile gate). It never
 * takes pointer events: scrolling over it is the page's, so it never fights the scroll on a touch
 * screen.
 */
export function TurnCanvas({ isActive, onFailure, onLost, ...scene }: TurnCanvasProps) {
  const reportLost = useEffectEvent(onLost);

  useEffect(() => () => reportLost(), []);

  return (
    <ManagedCanvas
      isActive={isActive}
      quality={scene.quality}
      fov={INITIAL_FOV}
      // A new finish brings new programs: the last frame holds until they have linked.
      compileKey={scene.colorKey}
      stage={STAGE_NAME}
      onFailure={onFailure}
      className="pointer-events-none!"
    >
      <TurnScene {...scene} />
    </ManagedCanvas>
  );
}
