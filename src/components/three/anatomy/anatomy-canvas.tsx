"use client";

import { useEffect, useEffectEvent } from "react";

import { ManagedCanvas } from "../canvas/managed-canvas";
import type { StageFailure } from "../canvas/use-live-stage";
import { DEFAULT_VIEW_PRESETS } from "../stage/camera-fit";
import { AnatomyScene, type AnatomySceneProps } from "./anatomy-scene";

export interface AnatomyCanvasProps extends AnatomySceneProps {
  /** On screen and the tab visible: render on demand. Otherwise paused. */
  isActive: boolean;
  onFailure: (failure: StageFailure) => void;
  /** The canvas went away (scrolled far off, failed, or the page was hidden): show the still. */
  onLost: () => void;
}

/**
 * Entry of Anatomy's lazy 3D chunk (loaded with next/dynamic when the plate nears the viewport):
 * one managed canvas (budgeted, paused offscreen, disposed on unmount) holding the scene. It draws
 * nothing until the scene's shaders have compiled, and never takes pointer events: the page
 * scrolls over it, so it never fights the scroll on a touch screen.
 */
export function AnatomyCanvas({ isActive, onFailure, onLost, ...scene }: AnatomyCanvasProps) {
  const reportLost = useEffectEvent(onLost);

  useEffect(() => () => reportLost(), []);

  return (
    <ManagedCanvas
      isActive={isActive}
      quality={scene.quality}
      fov={DEFAULT_VIEW_PRESETS.angle.fov}
      compileKey={scene.colorKey}
      onFailure={onFailure}
      stage="anatomy"
      className="pointer-events-none!"
    >
      <AnatomyScene {...scene} />
    </ManagedCanvas>
  );
}
