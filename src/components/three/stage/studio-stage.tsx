"use client";

import type { ReactNode } from "react";
import { Vector4 } from "three";

import { ContactShadows, NO_FRAME_FADE } from "./contact-shadows";
import { StageProvider } from "./stage-context";
import { useStageTone } from "./stage-tone";
import { StudioLighting, type RigYawSource } from "./studio-lighting";

/**
 * The studio: lighting rig, key-light shadows and soft contact shadows on an invisible ground at
 * y = 0. Products stand on that ground; the canvas stays transparent so the page's own ground
 * (stone, surface) shows through and the shadow sits on it. Live stages follow the appearance's
 * stage tone (stage-tone.ts): a dark ground gets more light and a lighter shadow; stills
 * (`deterministic`) keep the reference light the image pipeline was calibrated with.
 */
export interface StudioStageProps {
  /** Still-image mode for the renderer: no time-based animation, shadows re-rendered every frame. */
  deterministic?: boolean;
  /** Rotation of the lighting rig around +Y (follow the camera azimuth for turntable lighting). */
  rigYaw: RigYawSource;
  /** Radius of everything on the stage in metres; sets how soft the ground shadow is and how far it reaches. */
  radius: number;
  /** Self-shadowing from the key light (off on low-end devices). */
  keyShadows?: boolean;
  /** Ground shadow map resolution. */
  shadowResolution?: number;
  /** Key-light shadow map resolution (defaults to the still-image quality). */
  keyShadowMapSize?: number;
  /**
   * Fade of the ground shadow toward the edges of the frame (see ContactShadowsProps.frameFade).
   * Live stages fade at every edge by default, so no orbit ever cuts the shadow at the canvas edge;
   * stills frame their shadow inside the picture and pass their own.
   */
  shadowFrameFade?: Vector4;
  children: ReactNode;
}

/** Fade band of a live stage's ground shadow along every edge of the canvas. Shared: never mutate it. */
const LIVE_FRAME_FADE = new Vector4(0.06, 0.06, 0.06, 0.06);

export function StudioStage({
  deterministic = false,
  rigYaw,
  radius,
  keyShadows = true,
  shadowResolution = 1024,
  keyShadowMapSize,
  shadowFrameFade,
  children,
}: StudioStageProps) {
  const tone = useStageTone(!deterministic);
  return (
    <StageProvider deterministic={deterministic}>
      <StudioLighting
        rigYaw={rigYaw}
        sceneRadius={radius}
        keyShadows={keyShadows}
        shadowMapSize={keyShadowMapSize}
        intensity={tone.exposure}
      />
      {children}
      <ContactShadows
        radius={radius}
        strength={tone.shadow}
        resolution={shadowResolution}
        frameFade={shadowFrameFade ?? (deterministic ? NO_FRAME_FADE : LIVE_FRAME_FADE)}
      />
    </StageProvider>
  );
}
