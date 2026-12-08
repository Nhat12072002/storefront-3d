"use client";

import type { ReactNode } from "react";

import { ContactShadows } from "./contact-shadows";
import { StageProvider } from "./stage-context";
import { StudioLighting, type RigYawSource } from "./studio-lighting";

/**
 * The studio: lighting rig, key-light shadows and soft contact shadows on an invisible ground at
 * y = 0. Products stand on that ground; the canvas stays transparent so the page's own ground
 * (stone, surface) shows through and the shadow sits on it.
 */
export interface StudioStageProps {
  /** Still-image mode for the renderer: no time-based animation, shadows re-rendered every frame. */
  deterministic?: boolean;
  /** Rotation of the lighting rig around +Y (follow the camera azimuth for turntable lighting). */
  rigYaw: RigYawSource;
  /** Radius of everything on the stage in metres; sizes the shadow maps. */
  radius: number;
  /** Self-shadowing from the key light (off on low-end devices). */
  keyShadows?: boolean;
  /** Ground shadow map resolution. */
  shadowResolution?: number;
  /** Key-light shadow map resolution (defaults to the still-image quality). */
  keyShadowMapSize?: number;
  children: ReactNode;
}

const GROUND_COVERAGE = 4;

export function StudioStage({
  deterministic = false,
  rigYaw,
  radius,
  keyShadows = true,
  shadowResolution = 1024,
  keyShadowMapSize,
  children,
}: StudioStageProps) {
  const ground = Math.max(radius * GROUND_COVERAGE, 0.2);
  return (
    <StageProvider deterministic={deterministic}>
      <StudioLighting rigYaw={rigYaw} sceneRadius={radius} keyShadows={keyShadows} shadowMapSize={keyShadowMapSize} />
      {children}
      <ContactShadows width={ground} depth={ground} resolution={shadowResolution} />
    </StageProvider>
  );
}
